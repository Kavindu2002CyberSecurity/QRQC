import { NextResponse } from "next/server";
import {
  attachSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { getClientIpFromRequest, logAuditEvent } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import {
  checkRateLimit,
  clearRateLimit,
  recordRateLimitHit,
} from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validation";

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes

export async function POST(request: Request) {
  const ip = getClientIpFromRequest(request);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid login credentials." },
      { status: 400 }
    );
  }

  const { username, password } = parsed.data;
  const userKey = `login:${ip}:${username.toLowerCase()}`;
  const ipKey = `login-ip:${ip}`;

  const userLimit = checkRateLimit(userKey, MAX_FAILED_ATTEMPTS, WINDOW_MS);
  const ipLimit = checkRateLimit(ipKey, MAX_FAILED_ATTEMPTS * 2, WINDOW_MS);

  if (!userLimit.allowed || !ipLimit.allowed) {
    const retryAfter = Math.max(
      userLimit.retryAfterSeconds,
      ipLimit.retryAfterSeconds
    );
    await logAuditEvent({
      action: "ADMIN_LOGIN_RATE_LIMITED",
      details: `Rate limit triggered for username "${username}" from IP ${ip}.`,
      ipAddress: ip,
    });
    return NextResponse.json(
      {
        error: `Too many failed login attempts. Try again in ${Math.ceil(
          retryAfter / 60
        )} minute(s).`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(retryAfter) },
      }
    );
  }

  const user = await prisma.user.findUnique({
    where: { username },
  });

  if (!user || user.role !== "ADMIN") {
    recordRateLimitHit(userKey, MAX_FAILED_ATTEMPTS, WINDOW_MS);
    recordRateLimitHit(ipKey, MAX_FAILED_ATTEMPTS * 2, WINDOW_MS);
    await logAuditEvent({
      action: "ADMIN_LOGIN_FAILED",
      details: `Failed login attempt for unknown or non-admin username "${username}".`,
      ipAddress: ip,
    });
    return NextResponse.json(
      { error: "Invalid username or password." },
      { status: 401 }
    );
  }

  const isPasswordValid = await verifyPassword(password, user.passwordHash);
  if (!isPasswordValid) {
    recordRateLimitHit(userKey, MAX_FAILED_ATTEMPTS, WINDOW_MS);
    recordRateLimitHit(ipKey, MAX_FAILED_ATTEMPTS * 2, WINDOW_MS);
    await logAuditEvent({
      userId: user.id,
      action: "ADMIN_LOGIN_FAILED",
      targetId: user.id,
      details: `Incorrect password entered for admin "${username}".`,
      ipAddress: ip,
    });
    return NextResponse.json(
      { error: "Invalid username or password." },
      { status: 401 }
    );
  }

  clearRateLimit(userKey);

  await logAuditEvent({
    userId: user.id,
    action: "ADMIN_LOGIN_SUCCESS",
    targetId: user.id,
    details: `Admin "${user.username}" signed in.`,
    ipAddress: ip,
  });

  const response = NextResponse.json({
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
    },
  });

  return attachSessionCookie(response, {
    userId: user.id,
    username: user.username,
    role: "ADMIN",
  });
}
