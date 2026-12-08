import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import CheckInClient from "@/components/CheckInClient";
import { verifyWallQrToken } from "@/lib/qr";

export const dynamic = "force-dynamic";

interface CheckInPageProps {
  searchParams: Promise<{ token?: string }>;
}

export default async function CheckInPage({ searchParams }: CheckInPageProps) {
  const { token } = await searchParams;
  const verification = await verifyWallQrToken(token);

  if (!verification.valid || !token) {
    return (
      <main className="flex flex-1 items-center justify-center bg-slate-50 px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-red-700">
            <ShieldAlert className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Invalid or Expired Wall QR Code
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {verification.valid
              ? "Missing wall QR token."
              : verification.reason}
          </p>
          <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
            Please scan the current printed QR poster mounted on the QC
            workplace wall, or contact a QC Admin if the poster was recently
            replaced.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Return to Home
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="flex flex-1 items-center justify-center bg-slate-50 px-4 py-8">
      <CheckInClient
        token={token}
        workplaceName={verification.station.workplaceName}
        geofenceEnabled={verification.station.geofenceEnabled}
        radiusMeters={verification.station.radiusMeters}
        initialServerTime={new Date().toISOString()}
      />
    </main>
  );
}
