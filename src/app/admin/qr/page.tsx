import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import WallQrPosterClient from "@/components/WallQrPosterClient";
import { getAdminSession } from "@/lib/auth";
import { ensureStationConfig, signStationToken } from "@/lib/qr";

export const dynamic = "force-dynamic";

export default async function AdminQrPage() {
  const session = await getAdminSession();
  if (!session) {
    redirect("/login?next=/admin/qr");
  }

  const station = await ensureStationConfig();
  const signedToken = signStationToken(station.activeToken);
  const configuredAppUrl = (
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");

  return (
    <>
      <AdminNav username={session.username} />
      <main className="flex-1 bg-slate-50 px-4 py-8 sm:px-6">
        <WallQrPosterClient
          initialWorkplaceName={station.workplaceName}
          initialSignedToken={signedToken}
          initialUpdatedAt={station.updatedAt.toISOString()}
          geofenceEnabled={station.geofenceEnabled}
          radiusMeters={station.radiusMeters}
          configuredAppUrl={configuredAppUrl}
        />
      </main>
    </>
  );
}
