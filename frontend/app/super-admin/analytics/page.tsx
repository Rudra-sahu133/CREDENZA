"use client";

import { useCallback, useEffect, useState } from "react";
import { SuperAdminShell } from "@/components/super-admin/super-admin-shell";
import { buildPlatformReportCsv } from "@/lib/super-admin-reports";
import { fetchPlatformReports } from "@/services/super-admin";
import type { PlatformReports } from "@/types/super-admin";

function BarRow({
  label,
  value,
  max,
  tone = "bg-[#173b70]",
}: {
  label: string;
  value: number;
  max: number;
  tone?: string;
}) {
  const widthPct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="font-semibold text-slate-900">{value}</span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full transition-all ${tone}`} style={{ width: `${widthPct}%` }} />
      </div>
    </div>
  );
}

export default function SuperAdminAnalyticsPage() {
  const [reports, setReports] = useState<PlatformReports | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setReports(await fetchPlatformReports());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load platform reports.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  function handleExportCsv() {
    if (!reports) return;
    const csv = buildPlatformReportCsv(reports);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `credenza-platform-report-${reports.generatedAt.slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }

  const hasAnyRecords = Boolean(
    reports && (
      reports.workspaces.personal.total > 0 ||
      reports.workspaces.organization.total > 0 ||
      reports.compliance.professionals.total > 0 ||
      reports.invitations.total > 0
    ),
  );

  const growthMax = reports
    ? Math.max(
        1,
        reports.growth.last30Days.users,
        reports.growth.last30Days.organizations,
        reports.growth.last30Days.memberships,
        reports.growth.last30Days.invitations,
      )
    : 1;

  const assignmentMax = reports
    ? Math.max(
        1,
        reports.training.assignments.notStarted,
        reports.training.assignments.inProgress,
        reports.training.assignments.completed,
        reports.training.assignments.cancelled,
      )
    : 1;

  return (
    <SuperAdminShell>
      <main className="mx-auto max-w-7xl">
        <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-800">Platform Control Center</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Reports &amp; Analytics</h1>
            <p className="mt-1 text-sm text-slate-500">
              Aggregate platform growth, workspace adoption, compliance expiration, and training metrics.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={loading || !reports}
              onClick={handleExportCsv}
              className="rounded-xl bg-[#173b70] px-4 py-2 text-xs font-semibold text-white hover:bg-[#10264a] disabled:opacity-50"
            >
              Export CSV
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => void load()}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Refresh reports
            </button>
          </div>
        </header>

        {error && (
          <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {loading && !reports ? (
          <p role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
            Loading platform reports…
          </p>
        ) : reports && !hasAnyRecords ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">No platform activity recorded yet</h2>
            <p className="mt-1 text-sm text-slate-500">
              Aggregate metrics will appear here once workspaces, credentials, or invitations exist.
            </p>
          </section>
        ) : reports && (
          <>
            {/* Top KPI Summary */}
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-medium text-slate-500">30-day user growth</p>
                <p className="mt-2 text-3xl font-semibold text-slate-950">{reports.growth.last30Days.users}</p>
                <p className="mt-1 text-xs text-slate-500">{reports.growth.last7Days.users} in last 7 days</p>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-medium text-slate-500">Workspaces (Personal / Org)</p>
                <p className="mt-2 text-3xl font-semibold text-slate-950">
                  {reports.workspaces.personal.active} / {reports.workspaces.organization.active}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {reports.workspaces.personal.total + reports.workspaces.organization.total} total workspaces
                </p>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-medium text-slate-500">Expiring within 30 days</p>
                <p className="mt-2 text-3xl font-semibold text-amber-700">
                  {reports.compliance.licenses.expiringWithin30Days + reports.compliance.certificates.expiringWithin30Days}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {reports.compliance.licenses.expired + reports.compliance.certificates.expired} already expired
                </p>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-medium text-slate-500">Invitation acceptance rate</p>
                <p className="mt-2 text-3xl font-semibold text-emerald-700">{reports.invitations.acceptanceRate}%</p>
                <p className="mt-1 text-xs text-slate-500">
                  {reports.invitations.accepted} accepted of {reports.invitations.total} invitations
                </p>
              </article>
            </section>

            {/* Growth & Training Charts */}
            <section className="mt-6 grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-base font-semibold text-slate-900">Growth metrics (7d vs 30d)</h2>
                <div className="mt-4 space-y-3.5">
                  <BarRow label="Users (30d)" value={reports.growth.last30Days.users} max={growthMax} tone="bg-blue-700" />
                  <BarRow label="Users (7d)" value={reports.growth.last7Days.users} max={growthMax} tone="bg-sky-500" />
                  <BarRow label="Organizations (30d)" value={reports.growth.last30Days.organizations} max={growthMax} tone="bg-indigo-700" />
                  <BarRow label="Organizations (7d)" value={reports.growth.last7Days.organizations} max={growthMax} tone="bg-indigo-400" />
                  <BarRow label="Memberships (30d)" value={reports.growth.last30Days.memberships} max={growthMax} tone="bg-emerald-700" />
                  <BarRow label="Invitations (30d)" value={reports.growth.last30Days.invitations} max={growthMax} tone="bg-amber-600" />
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900">Courses &amp; assignment progress</h2>
                  <span className="text-xs font-semibold text-blue-800">
                    {reports.training.assignments.completionRate}% completion rate
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {reports.training.courses.active} active courses · {reports.training.courses.inactive} inactive
                </p>
                <div className="mt-4 space-y-3.5">
                  <BarRow label="Not started" value={reports.training.assignments.notStarted} max={assignmentMax} tone="bg-slate-500" />
                  <BarRow label="In progress" value={reports.training.assignments.inProgress} max={assignmentMax} tone="bg-sky-600" />
                  <BarRow label="Completed" value={reports.training.assignments.completed} max={assignmentMax} tone="bg-emerald-600" />
                  <BarRow label="Cancelled" value={reports.training.assignments.cancelled} max={assignmentMax} tone="bg-red-500" />
                </div>
              </div>
            </section>

            {/* Compliance & Workspace Tables */}
            <section className="mt-6 grid gap-6 lg:grid-cols-2">
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-base font-semibold text-slate-900">Compliance record status &amp; expiration</h2>
                <table className="mt-4 w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Module</th>
                      <th className="py-2 pr-3">Active</th>
                      <th className="py-2 pr-3">Inactive</th>
                      <th className="py-2 pr-3">Expired</th>
                      <th className="py-2">Due &le; 30d</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">Professionals</td>
                      <td className="py-2.5 pr-3">{reports.compliance.professionals.active}</td>
                      <td className="py-2.5 pr-3">{reports.compliance.professionals.inactive}</td>
                      <td className="py-2.5 pr-3 text-slate-400">&mdash;</td>
                      <td className="py-2.5 text-slate-400">&mdash;</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">
                        Licenses <span className="text-xs text-slate-500">({reports.compliance.licenses.pendingRenewal} renewal)</span>
                      </td>
                      <td className="py-2.5 pr-3">{reports.compliance.licenses.active}</td>
                      <td className="py-2.5 pr-3">{reports.compliance.licenses.inactive}</td>
                      <td className="py-2.5 pr-3 font-semibold text-red-700">{reports.compliance.licenses.expired}</td>
                      <td className="py-2.5 font-semibold text-amber-700">{reports.compliance.licenses.expiringWithin30Days}</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">Certificates</td>
                      <td className="py-2.5 pr-3">{reports.compliance.certificates.active}</td>
                      <td className="py-2.5 pr-3">{reports.compliance.certificates.inactive}</td>
                      <td className="py-2.5 pr-3 font-semibold text-red-700">{reports.compliance.certificates.expired}</td>
                      <td className="py-2.5 font-semibold text-amber-700">{reports.compliance.certificates.expiringWithin30Days}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-base font-semibold text-slate-900">Workspace &amp; invitation breakdown</h2>
                <table className="mt-4 w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">Total</th>
                      <th className="py-2 pr-3">Active</th>
                      <th className="py-2 pr-3">Inactive</th>
                      <th className="py-2">Provisioning</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">Personal Workspace</td>
                      <td className="py-2.5 pr-3">{reports.workspaces.personal.total}</td>
                      <td className="py-2.5 pr-3">{reports.workspaces.personal.active}</td>
                      <td className="py-2.5 pr-3">{reports.workspaces.personal.inactive}</td>
                      <td className="py-2.5">{reports.workspaces.personal.provisioning}</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">Organization Workspace</td>
                      <td className="py-2.5 pr-3">{reports.workspaces.organization.total}</td>
                      <td className="py-2.5 pr-3">{reports.workspaces.organization.active}</td>
                      <td className="py-2.5 pr-3">{reports.workspaces.organization.inactive}</td>
                      <td className="py-2.5">{reports.workspaces.organization.provisioning}</td>
                    </tr>
                  </tbody>
                </table>
                <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600">
                  <span>Pending: <strong className="text-slate-900">{reports.invitations.pending}</strong></span>
                  <span>Accepted: <strong className="text-emerald-700">{reports.invitations.accepted}</strong></span>
                  <span>Rejected: <strong className="text-red-700">{reports.invitations.rejected}</strong></span>
                  <span>Expired: <strong className="text-slate-900">{reports.invitations.expired}</strong></span>
                  <span>Revoked: <strong className="text-slate-900">{reports.invitations.revoked}</strong></span>
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </SuperAdminShell>
  );
}
