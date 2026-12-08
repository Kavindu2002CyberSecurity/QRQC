import { NextResponse } from "next/server";
import {
  getClientIpFromRequest,
  getTodayDateString,
  logAuditEvent,
} from "@/lib/audit";
import { haversineDistanceMeters } from "@/lib/geo";
import { prisma } from "@/lib/prisma";
import { verifyWallQrToken } from "@/lib/qr";
import { recordRateLimitHit } from "@/lib/rate-limit";
import { checkInSubmitSchema } from "@/lib/validation";

const SUBMIT_LIMIT = 20;
const SUBMIT_WINDOW_MS = 5 * 60 * 1000;

export async function POST(request: Request) {
  const ip = getClientIpFromRequest(request);
  const rate = recordRateLimitHit(`logs:${ip}`, SUBMIT_LIMIT, SUBMIT_WINDOW_MS);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many attendance submissions. Please wait ${rate.retryAfterSeconds}s and try again.`,
      },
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

  const parsed = checkInSubmitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid attendance input." },
      { status: 400 }
    );
  }

  const { token, regNumber, employeeName, remarks, latitude, longitude } =
    parsed.data;

  const verification = await verifyWallQrToken(token);
  if (!verification.valid) {
    await logAuditEvent({
      action: "CHECKIN_INVALID_TOKEN",
      targetId: regNumber,
      details: `Submission rejected for ${regNumber}: ${verification.reason}`,
      ipAddress: ip,
    });
    return NextResponse.json({ error: verification.reason }, { status: 403 });
  }

  const station = verification.station;
  let verifiedDistanceMeters: number | null = null;

  if (
    station.geofenceEnabled &&
    station.latitude !== null &&
    station.longitude !== null
  ) {
    if (
      latitude === null ||
      latitude === undefined ||
      longitude === null ||
      longitude === undefined
    ) {
      await logAuditEvent({
        action: "CHECKIN_GEOFENCE_BLOCKED",
        targetId: regNumber,
        details: `Blocked ${regNumber}: GPS location missing while geofence is enabled.`,
        ipAddress: ip,
      });
      return NextResponse.json(
        {
          error:
            "Workplace GPS verification is required. Please enable location access on your device and retry.",
        },
        { status: 403 }
      );
    }

    const distance = haversineDistanceMeters(
      latitude,
      longitude,
      station.latitude,
      station.longitude
    );
    verifiedDistanceMeters = Number(distance.toFixed(1));

    if (distance > station.radiusMeters) {
      await logAuditEvent({
        action: "CHECKIN_GEOFENCE_BLOCKED",
        targetId: regNumber,
        details: `Blocked ${regNumber}: distance ${Math.round(
          distance
        )}m exceeds allowed radius ${station.radiusMeters}m.`,
        ipAddress: ip,
      });
      return NextResponse.json(
        {
          error: `Location check failed: you are ${Math.round(
            distance
          )}m away from ${station.workplaceName} (allowed radius: ${
            station.radiusMeters
          }m).`,
          distanceMeters: verifiedDistanceMeters,
        },
        { status: 403 }
      );
    }
  } else if (
    latitude !== null &&
    latitude !== undefined &&
    longitude !== null &&
    longitude !== undefined &&
    station.latitude !== null &&
    station.longitude !== null
  ) {
    verifiedDistanceMeters = Number(
      haversineDistanceMeters(
        latitude,
        longitude,
        station.latitude,
        station.longitude
      ).toFixed(1)
    );
  }

  const serverNow = new Date();
  const today = getTodayDateString(serverNow);
  const cleanRemarks = remarks && remarks.length > 0 ? remarks : null;

  const openLog = await prisma.qcLog.findFirst({
    where: { regNumber, date: today, outTime: null },
    orderBy: { inTime: "desc" },
  });

  if (openLog) {
    const updatedLog = await prisma.qcLog.update({
      where: { id: openLog.id },
      data: {
        outTime: serverNow,
        remarks: cleanRemarks ?? openLog.remarks,
        distanceMeters: verifiedDistanceMeters ?? openLog.distanceMeters,
      },
    });

    await logAuditEvent({
      action: "EMPLOYEE_CHECK_OUT",
      targetId: updatedLog.id,
      details: `${updatedLog.regNumber} (${updatedLog.employeeName}) checked out at ${serverNow.toISOString()}${
        verifiedDistanceMeters !== null
          ? ` [distance: ${verifiedDistanceMeters}m]`
          : ""
      }.`,
      ipAddress: ip,
    });

    return NextResponse.json({
      mode: "CHECK_OUT",
      log: updatedLog,
      workplaceName: station.workplaceName,
    });
  }

  if (!employeeName || employeeName.trim().length < 2) {
    return NextResponse.json(
      { error: "Employee Name is required for Check-In." },
      { status: 400 }
    );
  }

  const cleanName = employeeName.trim();

  const [, createdLog] = await prisma.$transaction([
    prisma.employee.upsert({
      where: { regNumber },
      update: { name: cleanName },
      create: { regNumber, name: cleanName },
    }),
    prisma.qcLog.create({
      data: {
        regNumber,
        employeeName: cleanName,
        date: today,
        inTime: serverNow,
        outTime: null,
        remarks: cleanRemarks,
        distanceMeters: verifiedDistanceMeters,
      },
    }),
  ]);

  await logAuditEvent({
    action: "EMPLOYEE_CHECK_IN",
    targetId: createdLog.id,
    details: `${createdLog.regNumber} (${createdLog.employeeName}) checked in at ${serverNow.toISOString()}${
      verifiedDistanceMeters !== null
        ? ` [distance: ${verifiedDistanceMeters}m]`
        : ""
    }.`,
    ipAddress: ip,
  });

  return NextResponse.json(
    {
      mode: "CHECK_IN",
      log: createdLog,
      workplaceName: station.workplaceName,
    },
    { status: 201 }
  );
}
