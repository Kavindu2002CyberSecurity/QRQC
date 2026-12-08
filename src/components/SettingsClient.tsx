"use client";

import {
  AlertTriangle,
  CheckCircle2,
  LocateFixed,
  MapPin,
  Save,
} from "lucide-react";
import { FormEvent, useState } from "react";

interface SettingsClientProps {
  initialSettings: {
    workplaceName: string;
    geofenceEnabled: boolean;
    latitude: number | null;
    longitude: number | null;
    radiusMeters: number;
    updatedAt: string;
  };
}

export default function SettingsClient({
  initialSettings,
}: SettingsClientProps) {
  const [workplaceName, setWorkplaceName] = useState(
    initialSettings.workplaceName
  );
  const [geofenceEnabled, setGeofenceEnabled] = useState(
    initialSettings.geofenceEnabled
  );
  const [latitude, setLatitude] = useState(
    initialSettings.latitude !== null ? String(initialSettings.latitude) : ""
  );
  const [longitude, setLongitude] = useState(
    initialSettings.longitude !== null ? String(initialSettings.longitude) : ""
  );
  const [radiusMeters, setRadiusMeters] = useState(
    String(initialSettings.radiusMeters)
  );
  const [updatedAt, setUpdatedAt] = useState(initialSettings.updatedAt);

  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  function handleUseCurrentLocation() {
    setFeedback(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setFeedback({
        type: "error",
        text: "Geolocation is not supported in this browser.",
      });
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setLocating(false);
        setFeedback({
          type: "success",
          text: `Captured current coordinates (±${Math.round(
            pos.coords.accuracy
          )}m accuracy). Click Save Settings to apply.`,
        });
      },
      (err) => {
        setLocating(false);
        setFeedback({
          type: "error",
          text:
            err.code === err.PERMISSION_DENIED
              ? "Location permission denied. Allow browser location access to capture workplace coordinates."
              : "Could not read your current GPS location.",
        });
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);

    const parsedLat = latitude.trim() === "" ? null : Number(latitude.trim());
    const parsedLng = longitude.trim() === "" ? null : Number(longitude.trim());
    const parsedRadius = Number.parseInt(radiusMeters.trim(), 10);

    if (parsedLat !== null && Number.isNaN(parsedLat)) {
      setFeedback({ type: "error", text: "Latitude must be a valid number." });
      return;
    }
    if (parsedLng !== null && Number.isNaN(parsedLng)) {
      setFeedback({ type: "error", text: "Longitude must be a valid number." });
      return;
    }
    if (Number.isNaN(parsedRadius)) {
      setFeedback({
        type: "error",
        text: "Allowed radius must be a whole number of meters.",
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workplaceName: workplaceName.trim(),
          geofenceEnabled,
          latitude: parsedLat,
          longitude: parsedLng,
          radiusMeters: parsedRadius,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error ?? "Failed to save workplace settings.",
        });
        return;
      }

      setWorkplaceName(data.workplaceName);
      setGeofenceEnabled(data.geofenceEnabled);
      setLatitude(data.latitude !== null ? String(data.latitude) : "");
      setLongitude(data.longitude !== null ? String(data.longitude) : "");
      setRadiusMeters(String(data.radiusMeters));
      setUpdatedAt(data.updatedAt);

      setFeedback({
        type: "success",
        text: "Workplace and GPS geofencing settings saved (logged to Audit Trail).",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while saving settings.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Workplace &amp; GPS Geofence Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure the facility name printed on the wall QR poster and optional
          GPS radius enforcement to prevent off-site check-ins.
        </p>
      </div>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {feedback.type === "error" ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8"
      >
        <div>
          <label
            htmlFor="workplaceName"
            className="block text-sm font-semibold text-slate-800"
          >
            Workplace Name
          </label>
          <span
            id="workplaceName-hint"
            className="mt-0.5 block text-xs text-slate-500"
          >
            Displayed at the top of the printed A4 wall QR poster and check-in
            header.
          </span>
          <input
            id="workplaceName"
            name="workplaceName"
            type="text"
            required
            minLength={2}
            maxLength={100}
            aria-describedby="workplaceName-hint"
            value={workplaceName}
            onChange={(e) => setWorkplaceName(e.target.value)}
            className="mt-2 block min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900"
          />
        </div>

        <fieldset className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/60 p-5">
          <legend className="px-2 text-sm font-bold text-slate-900">
            GPS Geofencing (Anti-Remote Check-In)
          </legend>

          <div className="flex items-start gap-3">
            <input
              id="geofenceEnabled"
              name="geofenceEnabled"
              type="checkbox"
              checked={geofenceEnabled}
              onChange={(e) => setGeofenceEnabled(e.target.checked)}
              className="mt-1 h-5 w-5 rounded border-slate-400 accent-slate-900"
            />
            <div>
              <label
                htmlFor="geofenceEnabled"
                className="text-sm font-semibold text-slate-900"
              >
                Require Workplace GPS Verification on Check-In / Check-Out
              </label>
              <p className="mt-0.5 text-xs text-slate-600">
                When enabled, employees scanning the wall QR must share device GPS
                coordinates within the allowed radius below.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <MapPin className="h-4 w-4 text-sky-700" aria-hidden="true" />
              <span>Station Coordinates (WGS84)</span>
            </p>
            <button
              type="button"
              onClick={handleUseCurrentLocation}
              disabled={locating}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3.5 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100 disabled:opacity-60"
            >
              <LocateFixed className="h-4 w-4" aria-hidden="true" />
              <span>
                {locating ? "Reading GPS…" : "Use My Current Location"}
              </span>
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="latitude"
                className="block text-sm font-semibold text-slate-800"
              >
                Latitude
              </label>
              <input
                id="latitude"
                name="latitude"
                type="text"
                inputMode="decimal"
                required={geofenceEnabled}
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                placeholder="e.g. 12.971599"
                className="mt-1.5 block min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="longitude"
                className="block text-sm font-semibold text-slate-800"
              >
                Longitude
              </label>
              <input
                id="longitude"
                name="longitude"
                type="text"
                inputMode="decimal"
                required={geofenceEnabled}
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                placeholder="e.g. 77.594566"
                className="mt-1.5 block min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="radiusMeters"
              className="block text-sm font-semibold text-slate-800"
            >
              Allowed Radius (meters)
            </label>
            <span
              id="radius-hint"
              className="mt-0.5 block text-xs text-slate-500"
            >
              Recommended: 50–150 meters to account for indoor GPS drift.
            </span>
            <input
              id="radiusMeters"
              name="radiusMeters"
              type="text"
              inputMode="numeric"
              pattern="\d+"
              required
              aria-describedby="radius-hint"
              value={radiusMeters}
              onChange={(e) => setRadiusMeters(e.target.value)}
              className="mt-1.5 block min-h-[48px] w-full max-w-xs rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900"
            />
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
          <p className="text-xs text-slate-500">
            Last updated: {new Date(updatedAt).toLocaleString()}
          </p>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? "Saving…" : "Save Workplace Settings"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
