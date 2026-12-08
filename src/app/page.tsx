import Link from "next/link";
import {
  ClipboardList,
  MapPin,
  QrCode,
  ScanLine,
  Settings,
  ShieldCheck,
} from "lucide-react";
import { getAdminSession } from "@/lib/auth";
import { ensureStationConfig } from "@/lib/qr";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [session, station] = await Promise.all([
    getAdminSession(),
    ensureStationConfig(),
  ]);

  return (
    <main className="flex-1 bg-slate-50 px-4 py-12 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-8">
        <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-white">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{station.workplaceName}</span>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                station.geofenceEnabled
                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                  : "bg-slate-100 text-slate-600 ring-1 ring-slate-200"
              }`}
            >
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              {station.geofenceEnabled
                ? `GPS Geofence Active (${station.radiusMeters}m)`
                : "GPS Geofence Optional (Disabled)"}
            </span>
          </div>

          <h1 className="mt-5 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            QC Employee Attendance Portal
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-600">
            This facility uses a single HMAC-signed QR poster mounted on the
            workplace wall. Employees scan the wall poster with their phone
            camera to check in or check out with locked server timestamps.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            {session ? (
              <>
                <Link
                  href="/records"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
                >
                  <ClipboardList className="h-4 w-4" aria-hidden="true" />
                  <span>Open QC Records</span>
                </Link>
                <Link
                  href="/admin/qr"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100"
                >
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  <span>View &amp; Print Wall QR Poster</span>
                </Link>
                <Link
                  href="/admin/settings"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100"
                >
                  <Settings className="h-4 w-4" aria-hidden="true" />
                  <span>Workplace Settings</span>
                </Link>
              </>
            ) : (
              <Link
                href="/login"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Admin Sign In</span>
              </Link>
            )}
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
              <ScanLine className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              1. Scan Wall Poster
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Employees scan the printed QR poster at the QC floor entrance
              using any phone camera.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <MapPin className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              2. Verify Token &amp; GPS
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              The server validates the HMAC-signed token and optionally checks
              Haversine distance to block remote scans.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <ClipboardList className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              3. Smart Check-In / Out
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Entering an Employee Reg No auto-detects Check-In or Check-Out
              using locked server timestamps.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
