import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import AuditLogsClient, { AuditLogItem } from "@/components/AuditLogsClient";
import { getAdminSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const STANDARD_ACTIONS = [
  "ADMIN_LOGIN_SUCCESS",
  "ADMIN_LOGIN_FAILED",
  "ADMIN_LOGIN_RATE_LIMITED",
  "ADMIN_LOGOUT",
  "QR_TOKEN_RESET",
  "SETTINGS_UPDATED",
  "EMPLOYEE_CHECK_IN",
  "EMPLOYEE_CHECK_OUT",
  "CHECKIN_GEOFENCE_BLOCKED",
  "CHECKIN_INVALID_TOKEN",
  "RECORD_EDITED",
  "RECORD_DELETED",
  "RECORDS_CSV_EXPORTED",
];

export default async function AuditLogsPage() {
  const session = await getAdminSession();
  if (!session) {
    redirect("/login?next=/audit-logs");
  }

  const rows = await prisma.auditLog.findMany({
    include: {
      user: { select: { username: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  const initialLogs: AuditLogItem[] = rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    username: row.user?.username ?? null,
    action: row.action,
    targetId: row.targetId,
    details: row.details,
    ipAddress: row.ipAddress,
    createdAt: row.createdAt.toISOString(),
  }));

  const actionSet = new Set([
    ...STANDARD_ACTIONS,
    ...rows.map((r) => r.action),
  ]);

  return (
    <>
      <AdminNav username={session.username} />
      <main className="flex-1 bg-slate-50 px-4 py-8 sm:px-6">
        <AuditLogsClient
          initialLogs={initialLogs}
          availableActions={Array.from(actionSet)}
        />
      </main>
    </>
  );
}
