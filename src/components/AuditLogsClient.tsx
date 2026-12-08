"use client";

import { RefreshCw, Search, Shield } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

export interface AuditLogItem {
  id: string;
  userId: string | null;
  username: string | null;
  action: string;
  targetId: string | null;
  details: string;
  ipAddress: string | null;
  createdAt: string;
}

interface AuditLogsClientProps {
  initialLogs: AuditLogItem[];
  availableActions: string[];
}

function getActionBadgeClass(action: string): string {
  if (
    action.includes("FAILED") ||
    action.includes("BLOCKED") ||
    action.includes("INVALID") ||
    action.includes("DELETED") ||
    action.includes("RATE_LIMITED")
  ) {
    return "bg-red-100 text-red-800";
  }
  if (action.includes("RESET") || action.includes("EDITED") || action.includes("SETTINGS")) {
    return "bg-amber-100 text-amber-900";
  }
  if (action.includes("CHECK_IN") || action.includes("CHECK_OUT") || action.includes("SUCCESS")) {
    return "bg-emerald-100 text-emerald-800";
  }
  return "bg-slate-100 text-slate-800";
}

export default function AuditLogsClient({
  initialLogs,
  availableActions,
}: AuditLogsClientProps) {
  const [logs, setLogs] = useState<AuditLogItem[]>(initialLogs);
  const [actionFilter, setActionFilter] = useState("ALL");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);

  const fetchLogs = useCallback(async (actionVal: string, qVal: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (actionVal && actionVal !== "ALL") params.set("action", actionVal);
      if (qVal.trim()) params.set("q", qVal.trim());

      const res = await fetch(`/api/audit-logs?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      setLogs(
        data.logs.map(
          (item: {
            id: string;
            userId: string | null;
            user: { username: string } | null;
            action: string;
            targetId: string | null;
            details: string;
            ipAddress: string | null;
            createdAt: string;
          }) => ({
            id: item.id,
            userId: item.userId,
            username: item.user?.username ?? null,
            action: item.action,
            targetId: item.targetId,
            details: item.details,
            ipAddress: item.ipAddress,
            createdAt: item.createdAt,
          })
        )
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchLogs(actionFilter, query);
    }, 200);
    return () => clearTimeout(timer);
  }, [actionFilter, query, fetchLogs]);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <Shield className="h-6 w-6 text-slate-700" aria-hidden="true" />
            <span>Security &amp; Compliance Audit Logs</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Immutable read-only trail of admin logins, failed attempts, QR token
            rotations, geofence changes, attendance punches, edits, deletions,
            and CSV exports.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchLogs(actionFilter, query)}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      <search className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-7">
            <label
              htmlFor="audit-search"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
            >
              Search Details, Target ID, or IP
            </label>
            <div className="relative mt-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="audit-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search details, IP address, or employee reg no…"
                className="block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="md:col-span-5">
            <label
              htmlFor="audit-action"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
            >
              Event Type
            </label>
            <select
              id="audit-action"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="mt-1 block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="ALL">All Events</option>
              {availableActions.map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </select>
          </div>
        </div>
      </search>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">
              Read-only security and attendance audit log history
            </caption>
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-3.5">
                  Timestamp
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Action
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Actor
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Details
                </th>
                <th scope="col" className="px-4 py-3.5">
                  IP Address
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-12 text-center text-sm text-slate-500"
                  >
                    No audit log entries match the current filters.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-600">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold ${getActionBadgeClass(
                          log.action
                        )}`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs font-semibold text-slate-700">
                      {log.username ?? "Public / Employee"}
                    </td>
                    <td className="max-w-xl px-4 py-3.5 text-xs leading-relaxed text-slate-700">
                      {log.details}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-500">
                      {log.ipAddress ?? "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
