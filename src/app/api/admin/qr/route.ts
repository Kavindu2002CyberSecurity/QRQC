import { NextResponse } from "next/server";
import { requireAdminApiSession } from "@/lib/auth";
import { ensureStationConfig, signStationToken } from "@/lib/qr";

export async function GET() {
  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const station = await ensureStationConfig();
  const signedToken = signStationToken(station.activeToken);

  return NextResponse.json({
    workplaceName: station.workplaceName,
    signedToken,
    checkInPath: `/checkin?token=${encodeURIComponent(signedToken)}`,
    geofenceEnabled: station.geofenceEnabled,
    radiusMeters: station.radiusMeters,
    updatedAt: station.updatedAt.toISOString(),
  });
}
