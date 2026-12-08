import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireAdminApiSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const auth = await requireAdminApiSession();
  if (auth.errorResponse) return auth.errorResponse;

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

  const [records, total, checkedIn, checkedOut, locationVerified] =
    await Promise.all([
      prisma.qcLog.findMany({
        where,
        orderBy: [{ date: "desc" }, { inTime: "desc" }],
        take: 250,
      }),
      prisma.qcLog.count({ where }),
      prisma.qcLog.count({ where: { ...where, outTime: null } }),
      prisma.qcLog.count({ where: { ...where, outTime: { not: null } } }),
      prisma.qcLog.count({
        where: { ...where, distanceMeters: { not: null } },
      }),
    ]);

  return NextResponse.json({
    records,
    stats: {
      total,
      checkedIn,
      checkedOut,
      locationVerified,
    },
  });
}
