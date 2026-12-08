import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import SettingsClient from "@/components/SettingsClient";
import { getAdminSession } from "@/lib/auth";
import { ensureStationConfig } from "@/lib/qr";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const session = await getAdminSession();
  if (!session) {
    redirect("/login?next=/admin/settings");
  }

  const station = await ensureStationConfig();

  return (
    <>
      <AdminNav username={session.username} />
      <main className="flex-1 bg-slate-50 px-4 py-8 sm:px-6">
        <SettingsClient
          initialSettings={{
            workplaceName: station.workplaceName,
            geofenceEnabled: station.geofenceEnabled,
            latitude: station.latitude,
            longitude: station.longitude,
            radiusMeters: station.radiusMeters,
            updatedAt: station.updatedAt.toISOString(),
          }}
        />
      </main>
    </>
  );
}
