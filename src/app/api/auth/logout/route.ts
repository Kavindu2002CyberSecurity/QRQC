import { NextResponse } from "next/server";
import { clearSessionCookie, getAdminSession } from "@/lib/auth";
import { getClientIpFromRequest, logAuditEvent } from "@/lib/audit";

export async function POST(request: Request) {
  const ip = getClientIpFromRequest(request);
  const session = await getAdminSession();

  if (session) {
    await logAuditEvent({
      userId: session.userId,
      action: "ADMIN_LOGOUT",
      targetId: session.userId,
      details: `Admin "${session.username}" signed out.`,
      ipAddress: ip,
    });
  }

  const response = NextResponse.json({ ok: true });
  return clearSessionCookie(response);
}
