import { NextResponse } from "next/server";
import {
  getClientIpFromRequest,
  getTodayDateString,
  logAuditEvent,
} from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { verifyWallQrToken } from "@/lib/qr";
import { recordRateLimitHit } from "@/lib/rate-limit";
import { lookupSchema } from "@/lib/validation";

const LOOKUP_LIMIT = 30;
const LOOKUP_WINDOW_MS = 5 * 60 * 1000;

export async function POST(request: Request) {
  const ip = getClientIpFromRequest(request);
  const rate = recordRateLimitHit(`lookup:${ip}`, LOOKUP_LIMIT, LOOKUP_WINDOW_MS);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many lookup requests. Please wait a moment and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = lookupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid lookup input." },
      { status: 400 }
    );
  }

  const { token, regNumber } = parsed.data;

  const verification = await verifyWallQrToken(token);
  if (!verification.valid) {
    await logAuditEvent({
      action: "CHECKIN_INVALID_TOKEN",
      targetId: regNumber,
      details: `Lookup rejected for ${regNumber}: ${verification.reason}`,
      ipAddress: ip,
    });
    return NextResponse.json({ error: verification.reason }, { status: 403 });
  }

  const now = new Date();
  const today = getTodayDateString(now);

  const [employee, openLog] = await Promise.all([
    prisma.employee.findUnique({ where: { regNumber } }),
    prisma.qcLog.findFirst({
      where: { regNumber, date: today, outTime: null },
      orderBy: { inTime: "desc" },
    }),
  ]);

  if (openLog) {
    return NextResponse.json({
      mode: "CHECK_OUT",
      regNumber,
      savedName: openLog.employeeName,
      serverTime: now.toISOString(),
      todayDate: today,
      workplaceName: verification.station.workplaceName,
      geofence: {
        enabled: verification.station.geofenceEnabled,
        radiusMeters: verification.station.radiusMeters,
      },
      openLog: {
        id: openLog.id,
        employeeName: openLog.employeeName,
        inTime: openLog.inTime.toISOString(),
        remarks: openLog.remarks ?? "",
      },
    });
  }

  return NextResponse.json({
    mode: "CHECK_IN",
    regNumber,
    savedName: employee?.name ?? "",
    serverTime: now.toISOString(),
    todayDate: today,
    workplaceName: verification.station.workplaceName,
    geofence: {
      enabled: verification.station.geofenceEnabled,
      radiusMeters: verification.station.radiusMeters,
    },
    openLog: null,
  });
}
