import { NextResponse } from "next/server";
import { requireAdminApiSession } from "@/lib/auth";
import { getClientIpFromRequest, logAuditEvent } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import {
  ensureStationConfig,
  generateRawStationToken,
  signStationToken,
} from "@/lib/qr";

export async function POST(request: Request) {
  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const ip = getClientIpFromRequest(request);
  await ensureStationConfig();

  const newToken = generateRawStationToken();
  const updated = await prisma.stationConfig.update({
    where: { id: "default" },
    data: { activeToken: newToken },
  });

  await logAuditEvent({
    userId: auth.session.userId,
    action: "QR_TOKEN_RESET",
    targetId: updated.id,
    details: `Admin "${auth.session.username}" rotated the wall-mounted QR code token. Previous printed QR codes are now invalid.`,
    ipAddress: ip,
  });

  const signedToken = signStationToken(updated.activeToken);

  return NextResponse.json({
    workplaceName: updated.workplaceName,
    signedToken,
    checkInPath: `/checkin?token=${encodeURIComponent(signedToken)}`,
    updatedAt: updated.updatedAt.toISOString(),
  });
}
