import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireAdminApiSession } from "@/lib/auth";
import {
  getClientIpFromRequest,
  logAuditEvent,
  sanitizeCsvCell,
} from "@/lib/audit";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const ip = getClientIpFromRequest(request);
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const date = searchParams.get("date")?.trim() ?? "";
  const status = searchParams.get("status")?.trim() ?? "all";

  const where: Prisma.QcLogWhereInput = {};

  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    where.date = date;
  }

  if (status === "open") {
    where.outTime = null;
  } else if (status === "closed") {
    where.outTime = { not: null };
  }

  if (q) {
    where.OR = [
      { regNumber: { contains: q } },
      { employeeName: { contains: q } },
      { remarks: { contains: q } },
    ];
  }

  const records = await prisma.qcLog.findMany({
    where,
    orderBy: [{ date: "desc" }, { inTime: "desc" }],
    take: 5000,
  });

  const headers = [
    "Reg No",
    "Employee Name",
    "Date",
    "In Time",
    "Out Time",
    "Status",
    "Remarks",
    "Distance (m)",
    "Location Verified",
  ];

  const rows = records.map((rec) => [
    sanitizeCsvCell(rec.regNumber),
    sanitizeCsvCell(rec.employeeName),
    sanitizeCsvCell(rec.date),
    sanitizeCsvCell(rec.inTime.toISOString()),
    sanitizeCsvCell(rec.outTime ? rec.outTime.toISOString() : ""),
    sanitizeCsvCell(rec.outTime ? "Checked Out" : "Checked In"),
    sanitizeCsvCell(rec.remarks ?? ""),
    sanitizeCsvCell(
      rec.distanceMeters !== null ? rec.distanceMeters.toFixed(1) : ""
    ),
    sanitizeCsvCell(rec.distanceMeters !== null ? "Yes" : "Not Required"),
  ]);

  const csvContent = [
    headers.map(sanitizeCsvCell).join(","),
    ...rows.map((r) => r.join(",")),
  ].join("\r\n");

  await logAuditEvent({
    userId: auth.session.userId,
    action: "RECORDS_CSV_EXPORTED",
    details: `Exported ${records.length} QC attendance record(s) to CSV (date="${
      date || "all"
    }", status="${status}", q="${q || "-"}").`,
    ipAddress: ip,
  });

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="qc-attendance-records.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
