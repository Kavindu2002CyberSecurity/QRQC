import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";

const prisma = new PrismaClient();

function getTodayDateString(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function main() {
  const adminPasswordHash = await bcrypt.hash("Admin@1234", 12);

  const admin = await prisma.user.upsert({
    where: { username: "admin" },
    update: {},
    create: {
      username: "admin",
      passwordHash: adminPasswordHash,
      role: "ADMIN",
    },
  });

  const existingStation = await prisma.stationConfig.findUnique({
    where: { id: "default" },
  });

  if (!existingStation) {
    await prisma.stationConfig.create({
      data: {
        id: "default",
        workplaceName: "Main QC Inspection Floor",
        activeToken: crypto.randomBytes(24).toString("base64url"),
        geofenceEnabled: false,
        latitude: null,
        longitude: null,
        radiusMeters: 100,
      },
    });
  }

  const sampleEmployees = [
    { regNumber: "QC-1001", name: "Ananya Sharma" },
    { regNumber: "QC-1002", name: "Marcus Vance" },
    { regNumber: "QC-1003", name: "Priya Nair" },
  ];

  for (const emp of sampleEmployees) {
    await prisma.employee.upsert({
      where: { regNumber: emp.regNumber },
      update: { name: emp.name },
      create: emp,
    });
  }

  const existingLogs = await prisma.qcLog.count();
  if (existingLogs === 0) {
    const now = new Date();
    const today = getTodayDateString(now);

    const shift1In = new Date(now);
    shift1In.setHours(8, 15, 0, 0);
    const shift1Out = new Date(now);
    shift1Out.setHours(16, 30, 0, 0);

    const shift2In = new Date(now);
    shift2In.setHours(8, 42, 0, 0);

    const shift3In = new Date(now);
    shift3In.setHours(9, 5, 0, 0);

    await prisma.qcLog.createMany({
      data: [
        {
          regNumber: "QC-1001",
          employeeName: "Ananya Sharma",
          date: today,
          inTime: shift1In,
          outTime: shift1Out,
          remarks: "Line A — Optical Inspection",
          distanceMeters: 12.4,
        },
        {
          regNumber: "QC-1002",
          employeeName: "Marcus Vance",
          date: today,
          inTime: shift2In,
          outTime: null,
          remarks: "Line B — Torque Calibration",
          distanceMeters: 18.9,
        },
        {
          regNumber: "QC-1003",
          employeeName: "Priya Nair",
          date: today,
          inTime: shift3In,
          outTime: null,
          remarks: "Packaging & Final Seal Audit",
          distanceMeters: null,
        },
      ],
    });

    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: "SYSTEM_SEEDED",
        targetId: "default",
        details: "Seeded default admin account, station config, and 3 sample QC logs.",
        ipAddress: "127.0.0.1",
      },
    });
  }

  console.log("Seed completed successfully.");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
