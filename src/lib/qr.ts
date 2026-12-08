import crypto from "node:crypto";
import type { StationConfig } from "@prisma/client";
import { prisma } from "./prisma";

function getQrSigningSecret(): string {
  const secret = process.env.QR_SIGNING_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "QR_SIGNING_SECRET environment variable must be configured (min 16 chars)."
    );
  }
  return secret;
}

export function generateRawStationToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function signStationToken(activeToken: string): string {
  const sig = crypto
    .createHmac("sha256", getQrSigningSecret())
    .update(activeToken)
    .digest("base64url");
  return `${activeToken}.${sig}`;
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function ensureStationConfig(): Promise<StationConfig> {
  const existing = await prisma.stationConfig.findUnique({
    where: { id: "default" },
  });
  if (existing) return existing;

  return prisma.stationConfig.create({
    data: {
      id: "default",
      workplaceName: "Main QC Inspection Floor",
      activeToken: generateRawStationToken(),
      geofenceEnabled: false,
      radiusMeters: 100,
    },
  });
}

export async function verifyWallQrToken(
  signedToken: string | null | undefined
): Promise<
  | { valid: true; station: StationConfig }
  | { valid: false; reason: string }
> {
  if (!signedToken || typeof signedToken !== "string") {
    return { valid: false, reason: "Missing wall QR token." };
  }

  const parts = signedToken.trim().split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, reason: "Malformed wall QR token." };
  }

  const [rawToken, providedSig] = parts;
  const expectedSigned = signStationToken(rawToken);
  const expectedSig = expectedSigned.split(".")[1];

  if (!safeEqualStrings(providedSig, expectedSig)) {
    return { valid: false, reason: "Invalid wall QR signature." };
  }

  const station = await ensureStationConfig();
  if (!safeEqualStrings(rawToken, station.activeToken)) {
    return {
      valid: false,
      reason: "This wall QR code has been rotated or deactivated. Please scan the current wall poster.",
    };
  }

  return { valid: true, station };
}
