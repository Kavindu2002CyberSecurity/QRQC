import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import RecordsClient, { QcRecordItem } from "@/components/RecordsClient";
import { getTodayDateString } from "@/lib/audit";
import { getAdminSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function RecordsPage() {
  const session = await getAdminSession();
  if (!session) {
    redirect("/login?next=/records");
  }

  const [rows, total, checkedIn, checkedOut, locationVerified] =
    await Promise.all([
      prisma.qcLog.findMany({
        orderBy: [{ date: "desc" }, { inTime: "desc" }],
        take: 250,
      }),
      prisma.qcLog.count(),
      prisma.qcLog.count({ where: { outTime: null } }),
      prisma.qcLog.count({ where: { outTime: { not: null } } }),
      prisma.qcLog.count({ where: { distanceMeters: { not: null } } }),
    ]);

  const initialRecords: QcRecordItem[] = rows.map((r) => ({
    id: r.id,
    regNumber: r.regNumber,
    employeeName: r.employeeName,
    date: r.date,
    inTime: r.inTime.toISOString(),
    outTime: r.outTime ? r.outTime.toISOString() : null,
    remarks: r.remarks,
    distanceMeters: r.distanceMeters,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));

  return (
    <>
      <AdminNav username={session.username} />
      <main className="flex-1 bg-slate-50 px-4 py-8 sm:px-6">
        <RecordsClient
          initialRecords={initialRecords}
          initialStats={{ total, checkedIn, checkedOut, locationVerified }}
          todayDate={getTodayDateString()}
        />
      </main>
    </>
  );
}
