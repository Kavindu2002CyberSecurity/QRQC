"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Download,
  MapPin,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

export interface QcRecordItem {
  id: string;
  regNumber: string;
  employeeName: string;
  date: string;
  inTime: string;
  outTime: string | null;
  remarks: string | null;
  distanceMeters: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecordsStats {
  total: number;
  checkedIn: number;
  checkedOut: number;
  locationVerified: number;
}

interface RecordsClientProps {
  initialRecords: QcRecordItem[];
  initialStats: RecordsStats;
  todayDate: string;
}

function toLocalDateTimeInput(isoString: string | null): string {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
    d.getDate()
  )}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatTime(isoString: string | null): string {
  if (!isoString) return "—";
  return new Date(isoString).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function RecordsClient({
  initialRecords,
  initialStats,
  todayDate,
}: RecordsClientProps) {
  const [records, setRecords] = useState<QcRecordItem[]>(initialRecords);
  const [stats, setStats] = useState<RecordsStats>(initialStats);
  const [query, setQuery] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "closed">(
    "all"
  );
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Edit modal state
  const [editingRecord, setEditingRecord] = useState<QcRecordItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editInTime, setEditInTime] = useState("");
  const [editOutTime, setEditOutTime] = useState("");
  const [editRemarks, setEditRemarks] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const editDialogRef = useRef<HTMLDialogElement>(null);

  // Delete modal state
  const [deletingRecord, setDeletingRecord] = useState<QcRecordItem | null>(
    null
  );
  const [deleteLoading, setDeleteLoading] = useState(false);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  const fetchRecords = useCallback(
    async (qVal: string, dateVal: string, statusVal: string) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (qVal.trim()) params.set("q", qVal.trim());
        if (dateVal) params.set("date", dateVal);
        if (statusVal && statusVal !== "all") params.set("status", statusVal);

        const res = await fetch(`/api/records?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json();
        setRecords(data.records);
        setStats(data.stats);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchRecords(query, dateFilter, statusFilter);
    }, 200);
    return () => clearTimeout(timer);
  }, [query, dateFilter, statusFilter, fetchRecords]);

  function openEditModal(rec: QcRecordItem) {
    setEditingRecord(rec);
    setEditName(rec.employeeName);
    setEditDate(rec.date);
    setEditInTime(toLocalDateTimeInput(rec.inTime));
    setEditOutTime(toLocalDateTimeInput(rec.outTime));
    setEditRemarks(rec.remarks ?? "");
    setEditError(null);
    editDialogRef.current?.showModal();
  }

  async function handleSaveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingRecord) return;
    setEditError(null);
    setEditSaving(true);

    try {
      const inIso = new Date(editInTime).toISOString();
      const outIso = editOutTime ? new Date(editOutTime).toISOString() : null;

      const res = await fetch(`/api/records/${editingRecord.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeName: editName.trim(),
          date: editDate,
          inTime: inIso,
          outTime: outIso,
          remarks: editRemarks.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setEditError(data.error ?? "Failed to update record.");
        return;
      }

      editDialogRef.current?.close();
      setFeedback({
        type: "success",
        text: `Updated record for ${editingRecord.regNumber} and logged change to Audit Trail.`,
      });
      await fetchRecords(query, dateFilter, statusFilter);
    } catch {
      setEditError("Network error while saving record.");
    } finally {
      setEditSaving(false);
    }
  }

  function openDeleteModal(rec: QcRecordItem) {
    setDeletingRecord(rec);
    deleteDialogRef.current?.showModal();
  }

  async function handleConfirmDelete() {
    if (!deletingRecord) return;
    setDeleteLoading(true);

    try {
      const res = await fetch(`/api/records/${deletingRecord.id}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const data = await res.json();
        setFeedback({
          type: "error",
          text: data.error ?? "Failed to delete record.",
        });
        return;
      }

      deleteDialogRef.current?.close();
      setFeedback({
        type: "success",
        text: `Deleted log for ${deletingRecord.regNumber} and recorded deletion in Audit Trail.`,
      });
      await fetchRecords(query, dateFilter, statusFilter);
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while deleting record.",
      });
    } finally {
      setDeleteLoading(false);
    }
  }

  const exportParams = new URLSearchParams();
  if (query.trim()) exportParams.set("q", query.trim());
  if (dateFilter) exportParams.set("date", dateFilter);
  if (statusFilter !== "all") exportParams.set("status", statusFilter);
  const exportUrl = `/api/records/export?${exportParams.toString()}`;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header & Export */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            QC Attendance Records
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live employee check-in / check-out logs, GPS verification status,
            manual edits, and sanitized CSV export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => fetchRecords(query, dateFilter, statusFilter)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>

          <a
            href={exportUrl}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export to CSV</span>
          </a>
        </div>
      </div>

      {/* Stat Cards */}
      <section aria-label="Attendance summary" className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Matching Logs
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{stats.total}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 shadow-2xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
            Currently Checked In
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-950">
            {stats.checkedIn}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-2xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
            Completed Shifts
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-950">
            {stats.checkedOut}
          </p>
        </div>
        <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 shadow-2xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-800">
            GPS Verified
          </p>
          <p className="mt-1 text-2xl font-bold text-sky-950">
            {stats.locationVerified}
          </p>
        </div>
      </section>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "error" ? (
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setFeedback(null)}
            className="rounded-lg p-1 hover:bg-black/5"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <search className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-5">
            <label
              htmlFor="records-search"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
            >
              Search Reg No, Name, or Remarks
            </label>
            <div className="relative mt-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="records-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search QC-1001, Ananya, Line A…"
                className="block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="md:col-span-4">
            <label
              htmlFor="records-date"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
            >
              Filter Date
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="records-date"
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="block min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
              <button
                type="button"
                onClick={() =>
                  setDateFilter((prev) => (prev === todayDate ? "" : todayDate))
                }
                className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold ${
                  dateFilter === todayDate
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                Today
              </button>
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter("")}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  All
                </button>
              )}
            </div>
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="records-status"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
            >
              Shift Status
            </label>
            <select
              id="records-status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "all" | "open" | "closed")
              }
              className="mt-1 block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="all">All Statuses</option>
              <option value="open">Checked In (Active)</option>
              <option value="closed">Checked Out (Done)</option>
            </select>
          </div>
        </div>
      </search>

      {/* Records Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">
              Quality Control employee attendance logs
            </caption>
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-3.5">
                  Reg No
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Name
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Date
                </th>
                <th scope="col" className="px-4 py-3.5">
                  In Time
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Out Time
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Status
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Remarks
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Location Verified
                </th>
                <th scope="col" className="px-4 py-3.5 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-12 text-center text-sm text-slate-500"
                  >
                    No QC attendance records match the current filters.
                  </td>
                </tr>
              ) : (
                records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono font-bold text-slate-900">
                      {rec.regNumber}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-medium text-slate-900">
                      {rec.employeeName}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-600">
                      {rec.date}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-slate-800">
                      {formatTime(rec.inTime)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-slate-800">
                      {formatTime(rec.outTime)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      {rec.outTime ? (
                        <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                          Checked Out
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                          Checked In
                        </span>
                      )}
                    </td>
                    <td className="max-w-[220px] truncate px-4 py-3.5 text-slate-600">
                      {rec.remarks || "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      {rec.distanceMeters !== null ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-800 ring-1 ring-sky-200">
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          <span>{rec.distanceMeters.toFixed(1)}m</span>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">
                          Not Required
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(rec)}
                          aria-label={`Edit record for ${rec.regNumber} on ${rec.date}`}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openDeleteModal(rec)}
                          aria-label={`Delete record for ${rec.regNumber} on ${rec.date}`}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Native <dialog> Edit Modal */}
      <dialog ref={editDialogRef} aria-labelledby="edit-record-title">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 id="edit-record-title" className="text-lg font-bold text-slate-900">
                Edit Attendance Record
              </h1>
              <p className="mt-0.5 font-mono text-xs font-semibold text-slate-500">
                {editingRecord?.regNumber} · Logged to Audit Trail
              </p>
            </div>
            <button
              type="button"
              aria-label="Close edit dialog"
              onClick={() => editDialogRef.current?.close()}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSaveEdit} className="mt-5 space-y-4">
            {editError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800"
              >
                {editError}
              </div>
            )}

            <div>
              <label
                htmlFor="edit-name"
                className="block text-sm font-semibold text-slate-800"
              >
                Employee Name
              </label>
              <input
                id="edit-name"
                type="text"
                required
                autoFocus
                minLength={2}
                maxLength={80}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="mt-1 block min-h-[44px] w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="edit-date"
                className="block text-sm font-semibold text-slate-800"
              >
                Date
              </label>
              <input
                id="edit-date"
                type="date"
                required
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
                className="mt-1 block min-h-[44px] w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="edit-in"
                  className="block text-sm font-semibold text-slate-800"
                >
                  In Time
                </label>
                <input
                  id="edit-in"
                  type="datetime-local"
                  required
                  value={editInTime}
                  onChange={(e) => setEditInTime(e.target.value)}
                  className="mt-1 block min-h-[44px] w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="edit-out"
                    className="block text-sm font-semibold text-slate-800"
                  >
                    Out Time
                  </label>
                  {editOutTime && (
                    <button
                      type="button"
                      onClick={() => setEditOutTime("")}
                      className="text-xs font-semibold text-sky-700 hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  id="edit-out"
                  type="datetime-local"
                  value={editOutTime}
                  onChange={(e) => setEditOutTime(e.target.value)}
                  className="mt-1 block min-h-[44px] w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-remarks"
                className="block text-sm font-semibold text-slate-800"
              >
                Remarks
              </label>
              <input
                id="edit-remarks"
                type="text"
                maxLength={200}
                value={editRemarks}
                onChange={(e) => setEditRemarks(e.target.value)}
                className="mt-1 block min-h-[44px] w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => editDialogRef.current?.close()}
                disabled={editSaving}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="min-h-[44px] rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {editSaving ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      </dialog>

      {/* Native <dialog> Delete Confirmation Modal */}
      <dialog ref={deleteDialogRef} aria-labelledby="delete-record-title">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1
                id="delete-record-title"
                className="text-lg font-bold text-slate-900"
              >
                Delete Attendance Record?
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Permanently delete the log for{" "}
                <strong className="font-semibold text-slate-900">
                  {deletingRecord?.regNumber} ({deletingRecord?.employeeName})
                </strong>{" "}
                on {deletingRecord?.date}? This deletion is recorded in the
                Audit Trail.
              </p>
            </div>
          </div>

          <div className="mt-6 flex justify-end gap-2.5">
            <button
              type="button"
              autoFocus
              onClick={() => deleteDialogRef.current?.close()}
              disabled={deleteLoading}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={deleteLoading}
              className="min-h-[44px] rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
            >
              {deleteLoading ? "Deleting…" : "Delete Record"}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
