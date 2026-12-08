"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Printer,
  QrCode,
  RotateCcw,
  Smartphone,
  UserCheck,
} from "lucide-react";
import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import { useRef, useState, useSyncExternalStore } from "react";

interface WallQrPosterClientProps {
  initialWorkplaceName: string;
  initialSignedToken: string;
  initialUpdatedAt: string;
  geofenceEnabled: boolean;
  radiusMeters: number;
  configuredAppUrl?: string;
}

export default function WallQrPosterClient({
  initialWorkplaceName,
  initialSignedToken,
  initialUpdatedAt,
  geofenceEnabled,
  radiusMeters,
  configuredAppUrl = "",
}: WallQrPosterClientProps) {
  const [workplaceName, setWorkplaceName] = useState(initialWorkplaceName);
  const [signedToken, setSignedToken] = useState(initialSignedToken);
  const [updatedAt, setUpdatedAt] = useState(initialUpdatedAt);
  const [resetting, setResetting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const resetDialogRef = useRef<HTMLDialogElement>(null);
  const hiddenCanvasWrapRef = useRef<HTMLDivElement>(null);

  const browserOrigin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "http://localhost:3000"
  );

  const baseUrl = configuredAppUrl || browserOrigin;
  const checkInUrl = `${baseUrl}/checkin?token=${encodeURIComponent(signedToken)}`;

  function handlePrint() {
    window.print();
  }

  function handleDownloadPng() {
    const qrCanvas = hiddenCanvasWrapRef.current?.querySelector("canvas");
    if (!qrCanvas) return;

    // Render crisp A4-proportioned high-res poster PNG (1240 x 1754)
    const width = 1240;
    const height = 1754;
    const posterCanvas = document.createElement("canvas");
    posterCanvas.width = width;
    posterCanvas.height = height;
    const ctx = posterCanvas.getContext("2d");
    if (!ctx) return;

    // Pure white background & bold outer border
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 10;
    ctx.strokeRect(44, 44, width - 88, height - 88);

    // Top workplace badge
    ctx.fillStyle = "#000000";
    ctx.font = "bold 30px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(workplaceName.toUpperCase(), width / 2, 145);

    // Poster Header
    ctx.font = "900 48px sans-serif";
    ctx.fillText("QC ATTENDANCE —", width / 2, 230);
    ctx.fillText("SCAN TO CHECK IN / OUT", width / 2, 290);

    // Divider line
    ctx.fillRect(140, 330, width - 280, 4);

    // Draw high-res QR centered
    const qrSize = 760;
    const qrX = (width - qrSize) / 2;
    const qrY = 390;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

    // 3-step instructions
    const steps = [
      "1. Scan QR with phone camera",
      "2. Enter Employee Reg No",
      "3. Confirm Check-In or Check-Out",
    ];
    ctx.textAlign = "left";
    ctx.font = "bold 34px sans-serif";
    let stepY = 1265;
    for (const stepText of steps) {
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 3;
      ctx.strokeRect(140, stepY - 42, width - 280, 74);
      ctx.fillStyle = "#000000";
      ctx.fillText(stepText, 175, stepY + 6);
      stepY += 102;
    }

    // Footer caption
    ctx.textAlign = "center";
    ctx.font = "500 22px monospace";
    ctx.fillStyle = "#334155";
    ctx.fillText(
      "Single Wall Station QR · Error Correction Level H · Server-Locked Time",
      width / 2,
      1650
    );

    const dataUrl = posterCanvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `qc-wall-poster-${new Date().toISOString().slice(0, 10)}.png`;
    link.click();
  }

  async function handleConfirmReset() {
    setResetting(true);
    setError(null);
    setStatusMessage(null);

    try {
      const res = await fetch("/api/admin/qr/reset", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to reset wall QR token.");
        return;
      }

      setWorkplaceName(data.workplaceName);
      setSignedToken(data.signedToken);
      setUpdatedAt(data.updatedAt);
      setStatusMessage(
        "Wall QR token rotated. Old printed posters are now deactivated—print or download the new poster."
      );
      resetDialogRef.current?.close();
    } catch {
      setError("Network error while rotating QR token.");
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Control Bar (Hidden when printing) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Wall-Mounted QR Code &amp; Print Poster
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            One permanent HMAC-signed QR code (Error Correction Level{" "}
            <strong className="font-semibold text-slate-900">H</strong>) for{" "}
            <strong className="font-semibold text-slate-900">
              {workplaceName}
            </strong>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Print Wall Poster</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download High-Res PNG</span>
          </button>

          <button
            type="button"
            onClick={() => resetDialogRef.current?.showModal()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-2 text-sm font-semibold text-red-800 transition-colors hover:bg-red-100"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Reset &amp; Reprint QR</span>
          </button>
        </div>
      </div>

      {/* Status & Test Link (Hidden when printing) */}
      {(statusMessage || error) && (
        <div className="no-print">
          {statusMessage && (
            <div
              role="status"
              className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{statusMessage}</span>
            </div>
          )}
          {error && (
            <div
              role="alert"
              className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </div>
      )}

      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-xs text-slate-700">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <QrCode className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
          <span className="truncate font-mono">{checkInUrl}</span>
        </div>
        <div className="flex items-center gap-3">
          <span>
            Last rotated: {new Date(updatedAt).toLocaleString()}
          </span>
          <a
            href={`/checkin?token=${encodeURIComponent(signedToken)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline"
          >
            <span>Test Check-In URL</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Hidden High-Res Canvas used for PNG export */}
      <div ref={hiddenCanvasWrapRef} className="hidden" aria-hidden="true">
        <QRCodeCanvas
          value={checkInUrl}
          size={800}
          level="H"
          fgColor="#000000"
          bgColor="#ffffff"
          includeMargin={true}
        />
      </div>

      {/* Print-Ready A4 Wall Poster View */}
      <article
        aria-label="Printable A4 Wall Attendance Poster"
        className="print-poster-sheet mx-auto flex w-full max-w-[794px] flex-col items-center justify-between rounded-2xl border-4 border-black bg-white p-8 text-black shadow-lg sm:p-12"
      >
        <div className="w-full border-b-4 border-black pb-5 text-center">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-black">
            {workplaceName}
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-black sm:text-4xl">
            QC ATTENDANCE — SCAN TO CHECK IN / OUT
          </h2>
        </div>

        <div className="my-8 flex flex-col items-center justify-center">
          <div className="rounded-2xl border-2 border-black bg-white p-4">
            <QRCodeSVG
              value={checkInUrl}
              size={340}
              level="H"
              fgColor="#000000"
              bgColor="#ffffff"
              includeMargin={true}
              title="QC Attendance Wall QR Code"
            />
          </div>
          <p className="mt-3 text-xs font-bold uppercase tracking-widest text-neutral-700">
            {geofenceEnabled
              ? `On-Site GPS Verified (${radiusMeters}m Zone)`
              : "Point Phone Camera Here (1–2 ft away)"}
          </p>
        </div>

        <ol className="w-full max-w-xl space-y-3 text-left">
          <li className="flex items-center gap-4 rounded-xl border-2 border-black px-4 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black text-base font-black text-white">
              1
            </span>
            <Smartphone className="h-6 w-6 shrink-0 text-black" aria-hidden="true" />
            <span className="text-base font-bold text-black sm:text-lg">
              Scan QR with phone camera
            </span>
          </li>
          <li className="flex items-center gap-4 rounded-xl border-2 border-black px-4 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black text-base font-black text-white">
              2
            </span>
            <QrCode className="h-6 w-6 shrink-0 text-black" aria-hidden="true" />
            <span className="text-base font-bold text-black sm:text-lg">
              Enter Employee Reg No
            </span>
          </li>
          <li className="flex items-center gap-4 rounded-xl border-2 border-black px-4 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black text-base font-black text-white">
              3
            </span>
            <UserCheck className="h-6 w-6 shrink-0 text-black" aria-hidden="true" />
            <span className="text-base font-bold text-black sm:text-lg">
              Confirm Check-In or Check-Out
            </span>
          </li>
        </ol>

        <footer className="mt-8 w-full border-t-2 border-neutral-300 pt-3 text-center text-xs font-semibold uppercase tracking-wider text-neutral-600">
          Server-Locked Timestamps · Error Correction H · Do Not Tamper
        </footer>
      </article>

      {/* Native <dialog> Confirmation Modal for Emergency Token Rotation */}
      <dialog ref={resetDialogRef} aria-labelledby="reset-qr-title">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 id="reset-qr-title" className="text-lg font-bold text-slate-900">
                Reset &amp; Rotate Wall QR Code?
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Rotating the station token immediately invalidates the currently
                printed wall poster. Employees will not be able to check in until
                you print or display the newly generated QR poster.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button
              type="button"
              autoFocus
              onClick={() => resetDialogRef.current?.close()}
              disabled={resetting}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmReset}
              disabled={resetting}
              className="min-h-[44px] rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
            >
              {resetting ? "Rotating Token…" : "Confirm Reset & Generate New QR"}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
