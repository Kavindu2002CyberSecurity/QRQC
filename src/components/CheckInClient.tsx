"use client";

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

interface CheckInClientProps {
  token: string;
  workplaceName: string;
  geofenceEnabled: boolean;
  radiusMeters: number;
  initialServerTime: string;
}

type LookupResult = {
  mode: "CHECK_IN" | "CHECK_OUT";
  regNumber: string;
  savedName: string;
  serverTime: string;
  todayDate: string;
  workplaceName: string;
  geofence: {
    enabled: boolean;
    radiusMeters: number;
  };
  openLog: {
    id: string;
    employeeName: string;
    inTime: string;
    remarks: string;
  } | null;
};

type GpsState =
  | { status: "idle" | "disabled" }
  | { status: "acquiring" }
  | { status: "ready"; latitude: number; longitude: number; accuracy: number }
  | { status: "error"; message: string };

type CompletedReceipt = {
  mode: "CHECK_IN" | "CHECK_OUT";
  regNumber: string;
  employeeName: string;
  date: string;
  inTime: string;
  outTime: string | null;
  remarks: string | null;
  distanceMeters: number | null;
  workplaceName: string;
};

function formatClock(isoString: string): string {
  return new Date(isoString).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatDateTime(isoString: string): string {
  return new Date(isoString).toLocaleString([], {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function CheckInClient({
  token,
  workplaceName,
  geofenceEnabled,
  radiusMeters,
  initialServerTime,
}: CheckInClientProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [regNumber, setRegNumber] = useState("");
  const [lookupData, setLookupData] = useState<LookupResult | null>(null);
  const [employeeName, setEmployeeName] = useState("");
  const [remarks, setRemarks] = useState("");

  const [lookupLoading, setLookupLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<CompletedReceipt | null>(null);

  // Track server clock offset so the read-only timestamp preview ticks smoothly
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(() => {
    return new Date(initialServerTime).getTime() - Date.now();
  });
  const [liveServerIso, setLiveServerIso] = useState<string>(initialServerTime);

  const [gps, setGps] = useState<GpsState>(
    geofenceEnabled ? { status: "acquiring" } : { status: "disabled" }
  );

  const step2HeadingRef = useRef<HTMLHeadingElement>(null);
  const step3HeadingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setLiveServerIso(new Date(Date.now() + clockOffsetMs).toISOString());
    }, 1000);
    return () => clearInterval(timer);
  }, [clockOffsetMs]);

  const handleGeoSuccess = useCallback((position: GeolocationPosition) => {
    setGps({
      status: "ready",
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: Math.round(position.coords.accuracy),
    });
  }, []);

  const handleGeoError = useCallback((geoError: GeolocationPositionError) => {
    let message = "Unable to retrieve your GPS location.";
    if (geoError.code === geoError.PERMISSION_DENIED) {
      message =
        "Location permission was denied. Please allow location access in your browser settings and tap Retry GPS.";
    } else if (geoError.code === geoError.TIMEOUT) {
      message =
        "GPS request timed out. Please move near an open area and tap Retry GPS.";
    }
    setGps({ status: "error", message });
  }, []);

  const requestLocation = useCallback(() => {
    if (!geofenceEnabled) {
      setGps({ status: "disabled" });
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGps({
        status: "error",
        message: "This browser does not support GPS location services.",
      });
      return;
    }

    setGps({ status: "acquiring" });
    navigator.geolocation.getCurrentPosition(handleGeoSuccess, handleGeoError, {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 0,
    });
  }, [geofenceEnabled, handleGeoSuccess, handleGeoError]);

  useEffect(() => {
    if (!geofenceEnabled) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      const id = setTimeout(() => {
        setGps({
          status: "error",
          message: "This browser does not support GPS location services.",
        });
      }, 0);
      return () => clearTimeout(id);
    }
    navigator.geolocation.getCurrentPosition(handleGeoSuccess, handleGeoError, {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 0,
    });
  }, [geofenceEnabled, handleGeoSuccess, handleGeoError]);

  async function handleLookup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLookupLoading(true);

    try {
      const res = await fetch("/api/logs/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          regNumber: regNumber.trim().toUpperCase(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unable to look up Employee Registration Number.");
        return;
      }

      const result = data as LookupResult;
      setClockOffsetMs(new Date(result.serverTime).getTime() - Date.now());
      setLiveServerIso(result.serverTime);
      setLookupData(result);
      setRegNumber(result.regNumber);

      if (result.mode === "CHECK_OUT" && result.openLog) {
        setEmployeeName(result.openLog.employeeName);
        setRemarks(result.openLog.remarks ?? "");
      } else {
        setEmployeeName(result.savedName ?? "");
        setRemarks("");
      }

      setStep(2);
      setTimeout(() => step2HeadingRef.current?.focus(), 0);
    } catch {
      setError("Network error while looking up employee record.");
    } finally {
      setLookupLoading(false);
    }
  }

  async function handleSubmitAttendance(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!lookupData) return;
    setError(null);

    if (geofenceEnabled && gps.status !== "ready") {
      setError(
        gps.status === "error"
          ? gps.message
          : "Waiting for GPS verification. Please allow location access or tap Retry GPS."
      );
      return;
    }

    setSubmitLoading(true);
    try {
      const payload = {
        token,
        regNumber: lookupData.regNumber,
        employeeName:
          lookupData.mode === "CHECK_IN" ? employeeName.trim() : undefined,
        remarks: remarks.trim() || null,
        latitude: gps.status === "ready" ? gps.latitude : null,
        longitude: gps.status === "ready" ? gps.longitude : null,
      };

      const res = await fetch("/api/logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to record attendance.");
        return;
      }

      setReceipt({
        mode: data.mode,
        regNumber: data.log.regNumber,
        employeeName: data.log.employeeName,
        date: data.log.date,
        inTime: data.log.inTime,
        outTime: data.log.outTime,
        remarks: data.log.remarks,
        distanceMeters: data.log.distanceMeters,
        workplaceName: data.workplaceName ?? workplaceName,
      });
      setStep(3);
      setTimeout(() => step3HeadingRef.current?.focus(), 0);
    } catch {
      setError("Network error while submitting attendance.");
    } finally {
      setSubmitLoading(false);
    }
  }

  function handleResetFlow() {
    setStep(1);
    setRegNumber("");
    setEmployeeName("");
    setRemarks("");
    setLookupData(null);
    setReceipt(null);
    setError(null);
    if (geofenceEnabled) {
      requestLocation();
    }
  }

  return (
    <div className="mx-auto w-full max-w-md space-y-4">
      {/* Workplace Header Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-700">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Verified Wall QR Station</span>
            </p>
            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
              {workplaceName}
            </h1>
          </div>
          <div className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-right">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Server Time
            </p>
            <p className="font-mono text-xs font-bold text-slate-800">
              {formatClock(liveServerIso)}
            </p>
          </div>
        </div>

        {/* GPS Geofence Status Bar */}
        {geofenceEnabled ? (
          <div
            aria-live="polite"
            className={`mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              gps.status === "ready"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : gps.status === "error"
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-amber-200 bg-amber-50 text-amber-900"
            }`}
          >
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {gps.status === "acquiring" &&
                  `Verifying GPS location (within ${radiusMeters}m)…`}
                {gps.status === "ready" &&
                  `GPS Ready (±${gps.accuracy}m accuracy · ${radiusMeters}m zone)`}
                {gps.status === "error" && gps.message}
              </span>
            </div>
            {(gps.status === "error" || gps.status === "ready") && (
              <button
                type="button"
                onClick={() => requestLocation()}
                className="inline-flex items-center gap-1 rounded-lg bg-white/90 px-2.5 py-1 text-xs font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-white"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Refresh GPS</span>
              </button>
            )}
          </div>
        ) : (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span>GPS geofencing is currently disabled for this station.</span>
          </div>
        )}
      </div>

      {/* Progress Indicator */}
      <nav aria-label="Check-in steps" className="px-1">
        <ol className="grid grid-cols-3 gap-2 text-center text-xs font-semibold">
          <li
            aria-current={step === 1 ? "step" : undefined}
            className={`rounded-lg py-1.5 ${
              step === 1
                ? "bg-slate-900 text-white"
                : step > 1
                ? "bg-emerald-100 text-emerald-800"
                : "bg-slate-200 text-slate-600"
            }`}
          >
            1. Reg No
          </li>
          <li
            aria-current={step === 2 ? "step" : undefined}
            className={`rounded-lg py-1.5 ${
              step === 2
                ? "bg-slate-900 text-white"
                : step > 2
                ? "bg-emerald-100 text-emerald-800"
                : "bg-slate-200 text-slate-600"
            }`}
          >
            2. Confirm
          </li>
          <li
            aria-current={step === 3 ? "step" : undefined}
            className={`rounded-lg py-1.5 ${
              step === 3
                ? "bg-emerald-700 text-white"
                : "bg-slate-200 text-slate-600"
            }`}
          >
            3. Recorded
          </li>
        </ol>
      </nav>

      {/* Error Alert */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* STEP 1: Employee Registration Number */}
      {step === 1 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">
            Step 1: Enter Employee Reg No
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            We will automatically detect whether you are checking in or checking
            out for today.
          </p>

          <form onSubmit={handleLookup} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="regNumber"
                className="block text-sm font-semibold text-slate-800"
              >
                Employee Registration Number
              </label>
              <span
                id="regNumber-hint"
                className="mt-0.5 block text-xs text-slate-500"
              >
                Example: QC-1001 or QC-1002
              </span>
              <input
                id="regNumber"
                name="regNumber"
                type="text"
                required
                minLength={2}
                maxLength={32}
                autoFocus
                autoCorrect="off"
                autoCapitalize="characters"
                spellCheck={false}
                enterKeyHint="next"
                aria-describedby="regNumber-hint"
                value={regNumber}
                onChange={(e) => setRegNumber(e.target.value.toUpperCase())}
                placeholder="QC-1001"
                className="mt-2 block min-h-[52px] w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-mono text-base font-semibold uppercase tracking-wide text-slate-900 shadow-2xs focus:border-sky-600"
              />
            </div>

            <button
              type="submit"
              disabled={lookupLoading}
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-base font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
            >
              <span>{lookupLoading ? "Checking status…" : "Next"}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </section>
      )}

      {/* STEP 2: Smart Auto-Detected Check-In or Check-Out Form */}
      {step === 2 && lookupData && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${
                lookupData.mode === "CHECK_IN"
                  ? "bg-sky-100 text-sky-800"
                  : "bg-amber-100 text-amber-900"
              }`}
            >
              {lookupData.mode === "CHECK_IN" ? (
                <>
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Check-In Mode</span>
                </>
              ) : (
                <>
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Check-Out / Update Mode</span>
                </>
              )}
            </span>

            <button
              type="button"
              onClick={() => {
                setStep(1);
                setError(null);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Change Reg No</span>
            </button>
          </div>

          <h2
            ref={step2HeadingRef}
            tabIndex={-1}
            className="mt-3 text-lg font-bold text-slate-900 focus:outline-none"
          >
            {lookupData.mode === "CHECK_IN"
              ? `Check In — ${lookupData.regNumber}`
              : `Check Out — ${lookupData.regNumber}`}
          </h2>

          <form onSubmit={handleSubmitAttendance} className="mt-5 space-y-4">
            {lookupData.mode === "CHECK_IN" ? (
              <>
                <div>
                  <label
                    htmlFor="employeeName"
                    className="block text-sm font-semibold text-slate-800"
                  >
                    Employee Name
                  </label>
                  <input
                    id="employeeName"
                    name="employeeName"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    autoComplete="name"
                    enterKeyHint="next"
                    value={employeeName}
                    onChange={(e) => setEmployeeName(e.target.value)}
                    placeholder="Enter your full name"
                    className="mt-1.5 block min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 focus:border-sky-600"
                  />
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Locked In Time (Server Clock)</span>
                    </span>
                    <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  </div>
                  <p className="mt-1 font-mono text-base font-bold text-slate-900">
                    {formatDateTime(liveServerIso)}
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs font-semibold text-slate-500">
                    Employee Name
                  </p>
                  <p className="mt-0.5 text-base font-bold text-slate-900">
                    {lookupData.openLog?.employeeName}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-xs font-semibold text-slate-500">
                      Checked In At
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                      {lookupData.openLog
                        ? formatClock(lookupData.openLog.inTime)
                        : "-"}
                    </p>
                  </div>

                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-amber-800">
                      <span>Locked Out Time</span>
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    </div>
                    <p className="mt-0.5 font-mono text-sm font-bold text-amber-950">
                      {formatClock(liveServerIso)}
                    </p>
                  </div>
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="remarks"
                className="block text-sm font-semibold text-slate-800"
              >
                QC Remarks / Station{" "}
                <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <input
                id="remarks"
                name="remarks"
                type="text"
                maxLength={200}
                enterKeyHint="done"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g. Line A — Optical Inspection"
                className="mt-1.5 block min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 focus:border-sky-600"
              />
            </div>

            <button
              type="submit"
              disabled={submitLoading}
              className={`inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-base font-semibold text-white transition-colors disabled:opacity-60 ${
                lookupData.mode === "CHECK_IN"
                  ? "bg-sky-700 hover:bg-sky-800"
                  : "bg-amber-700 hover:bg-amber-800"
              }`}
            >
              {lookupData.mode === "CHECK_IN" ? (
                <>
                  <LogIn className="h-5 w-5" aria-hidden="true" />
                  <span>
                    {submitLoading ? "Recording Check-In…" : "Confirm Check-In"}
                  </span>
                </>
              ) : (
                <>
                  <LogOut className="h-5 w-5" aria-hidden="true" />
                  <span>
                    {submitLoading ? "Recording Check-Out…" : "Confirm Check-Out"}
                  </span>
                </>
              )}
            </button>
          </form>
        </section>
      )}

      {/* STEP 3: Confirmation Receipt */}
      {step === 3 && receipt && (
        <section
          aria-live="polite"
          className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h2
                ref={step3HeadingRef}
                tabIndex={-1}
                className="text-lg font-bold text-slate-900 focus:outline-none"
              >
                {receipt.mode === "CHECK_IN"
                  ? "Check-In Confirmed"
                  : "Check-Out Confirmed"}
              </h2>
              <p className="text-sm text-slate-600">{receipt.workplaceName}</p>
            </div>
          </div>

          <dl className="mt-5 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm">
            <div className="flex justify-between py-2.5">
              <dt className="font-medium text-slate-500">Reg No</dt>
              <dd className="font-mono font-bold text-slate-900">
                {receipt.regNumber}
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="font-medium text-slate-500">Employee</dt>
              <dd className="font-semibold text-slate-900">
                {receipt.employeeName}
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="font-medium text-slate-500">In Time</dt>
              <dd className="font-mono font-semibold text-slate-900">
                {formatDateTime(receipt.inTime)}
              </dd>
            </div>
            {receipt.outTime && (
              <div className="flex justify-between py-2.5">
                <dt className="font-medium text-slate-500">Out Time</dt>
                <dd className="font-mono font-semibold text-slate-900">
                  {formatDateTime(receipt.outTime)}
                </dd>
              </div>
            )}
            {receipt.remarks && (
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="font-medium text-slate-500">Remarks</dt>
                <dd className="text-right font-medium text-slate-800">
                  {receipt.remarks}
                </dd>
              </div>
            )}
            {receipt.distanceMeters !== null && (
              <div className="flex justify-between py-2.5">
                <dt className="font-medium text-slate-500">GPS Verified</dt>
                <dd className="font-semibold text-emerald-700">
                  Within {receipt.distanceMeters.toFixed(1)}m
                </dd>
              </div>
            )}
          </dl>

          <button
            type="button"
            onClick={handleResetFlow}
            className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Done / Next Employee
          </button>
        </section>
      )}
    </div>
  );
}
