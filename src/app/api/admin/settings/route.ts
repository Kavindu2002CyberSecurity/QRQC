import { NextResponse } from "next/server";
import { requireAdminApiSession } from "@/lib/auth";
import { getClientIpFromRequest, logAuditEvent } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { ensureStationConfig } from "@/lib/qr";
import { settingsSchema } from "@/lib/validation";

export async function GET() {
  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const station = await ensureStationConfig();

  return NextResponse.json({
    workplaceName: station.workplaceName,
    geofenceEnabled: station.geofenceEnabled,
    latitude: station.latitude,
    longitude: station.longitude,
    radiusMeters: station.radiusMeters,
    updatedAt: station.updatedAt.toISOString(),
  });
}

export async function PUT(request: Request) {
  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const ip = getClientIpFromRequest(request);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid settings payload." },
      { status: 400 }
    );
  }

  const previous = await ensureStationConfig();
  const data = parsed.data;

  const updated = await prisma.stationConfig.update({
    where: { id: "default" },
    data: {
      workplaceName: data.workplaceName,
      geofenceEnabled: data.geofenceEnabled,
      latitude: data.latitude,
      longitude: data.longitude,
      radiusMeters: data.radiusMeters,
    },
  });

  await logAuditEvent({
    userId: auth.session.userId,
    action: "SETTINGS_UPDATED",
    targetId: updated.id,
    details: `Workplace="${updated.workplaceName}" (was "${previous.workplaceName}"), Geofence=${updated.geofenceEnabled} (was ${previous.geofenceEnabled}), Coords=(${updated.latitude ?? "null"}, ${updated.longitude ?? "null"}), Radius=${updated.radiusMeters}m.`,
    ipAddress: ip,
  });

  return NextResponse.json({
    workplaceName: updated.workplaceName,
    geofenceEnabled: updated.geofenceEnabled,
    latitude: updated.latitude,
    longitude: updated.longitude,
    radiusMeters: updated.radiusMeters,
    updatedAt: updated.updatedAt.toISOString(),
  });
}
