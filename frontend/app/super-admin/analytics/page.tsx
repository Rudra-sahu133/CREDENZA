"use client";

import { useCallback, useEffect, useState } from "react";
import { SuperAdminShell } from "@/components/super-admin/super-admin-shell";
import { buildDailyAcquisitionCsv, buildPlatformReportCsv } from "@/lib/super-admin-reports";
import { fetchPlatformDailyAcquisition, fetchPlatformReports } from "@/services/super-admin";
import type { PlatformDailyAcquisition, PlatformReports } from "@/types/super-admin";

function formatDelta(delta: number): string {
  if (delta > 0) return `+${delta}`;
  return String(delta);
}

function deltaTone(delta: number): string {
  if (delta > 0) return "text-emerald-700";
  if (delta < 0) return "text-red-700";
  return "text-slate-500";
}

function downloadCsvFile(csv: string, filename: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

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
  const [acquisition, setAcquisition] = useState<PlatformDailyAcquisition | null>(null);
  const [acquisitionDays, setAcquisitionDays] = useState<7 | 30>(30);
  const [loading, setLoading] = useState(true);
  const [acquisitionLoading, setAcquisitionLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [acquisitionError, setAcquisitionError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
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

  const loadAcquisition = useCallback(async (days: 7 | 30) => {
    setAcquisitionLoading(true);
    setAcquisitionError(null);
    try {
      setAcquisition(await fetchPlatformDailyAcquisition(days));
    } catch (cause) {
      setAcquisitionError(cause instanceof Error ? cause.message : "Unable to load daily acquisition report.");
    } finally {
      setAcquisitionLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadReports);
  }, [loadReports]);

  useEffect(() => {
    void Promise.resolve().then(() => loadAcquisition(acquisitionDays));
  }, [acquisitionDays, loadAcquisition]);

  function handleExportCsv() {
    if (!reports) return;
    downloadCsvFile(
      buildPlatformReportCsv(reports),
      `credenza-platform-report-${reports.generatedAt.slice(0, 10)}.csv`,
    );
  }

  function handleExportAcquisitionCsv() {
    if (!acquisition) return;
    downloadCsvFile(
      buildDailyAcquisitionCsv(acquisition),
      `credenza-daily-acquisition-${acquisition.days}d-${acquisition.generatedAt.slice(0, 10)}.csv`,
    );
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
              onClick={() => {
                void loadReports();
                void loadAcquisition(acquisitionDays);
              }}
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

        {/* Daily User & Organization Acquisition (Database-Derived) */}
        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-slate-900">Daily User &amp; Organization Acquisition</h2>
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800">
                  Database-derived (UTC timestamps)
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Computed from MongoDB user and organization creation timestamps. GA4 traffic and active-user metrics are not queried by the backend.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label="Acquisition date range" className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                {([7, 30] as const).map((days) => (
                  <button
                    key={days}
                    type="button"
                    aria-pressed={acquisitionDays === days}
                    onClick={() => setAcquisitionDays(days)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      acquisitionDays === days
                        ? "bg-[#173b70] text-white"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {days} days
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={acquisitionLoading || !acquisition}
                onClick={handleExportAcquisitionCsv}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Export Daily CSV
              </button>
            </div>
          </div>

          {acquisitionError && (
            <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {acquisitionError}
            </div>
          )}

          {acquisitionLoading && !acquisition ? (
            <p role="status" className="mt-5 text-sm text-slate-500">Loading daily acquisition metrics…</p>
          ) : acquisition && (
            <>
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <article className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <p className="text-xs font-medium text-slate-500">New users today (UTC)</p>
                  <p className="mt-1.5 text-2xl font-semibold text-slate-950">{acquisition.totals.todayUsers}</p>
                  <p className={`mt-1 text-xs font-medium ${deltaTone(acquisition.totals.usersDayOverDayDelta)}`}>
                    {formatDelta(acquisition.totals.usersDayOverDayDelta)} vs previous day ({acquisition.totals.previousDayUsers})
                  </p>
                </article>
                <article className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <p className="text-xs font-medium text-slate-500">New organizations today (UTC)</p>
                  <p className="mt-1.5 text-2xl font-semibold text-slate-950">{acquisition.totals.todayOrganizations}</p>
                  <p className={`mt-1 text-xs font-medium ${deltaTone(acquisition.totals.organizationsDayOverDayDelta)}`}>
                    {formatDelta(acquisition.totals.organizationsDayOverDayDelta)} vs previous day ({acquisition.totals.previousDayOrganizations})
                  </p>
                </article>
                <article className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <p className="text-xs font-medium text-slate-500">{acquisition.days}-day new users</p>
                  <p className="mt-1.5 text-2xl font-semibold text-slate-950">{acquisition.totals.users}</p>
                  <p className="mt-1 text-xs text-slate-500">Verified database registrations</p>
                </article>
                <article className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <p className="text-xs font-medium text-slate-500">{acquisition.days}-day new organizations</p>
                  <p className="mt-1.5 text-2xl font-semibold text-slate-950">{acquisition.totals.organizations}</p>
                  <p className="mt-1 text-xs text-slate-500">Organizations created in range</p>
                </article>
              </div>

              {acquisition.totals.users === 0 && acquisition.totals.organizations === 0 ? (
                <p className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-5 text-center text-sm text-slate-500">
                  No new user registrations or organization creations recorded in the last {acquisition.days} days.
                </p>
              ) : (
                <>
                  {/* Daily trend bar chart */}
                  <div className="mt-6">
                    <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
                      <span>Daily trend ({acquisition.days}d UTC)</span>
                      <span className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#173b70]" /> Users</span>
                        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-sky-500" /> Organizations</span>
                      </span>
                    </div>
                    <div className="flex h-36 items-end gap-1 rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                      {(() => {
                        const maxDaily = Math.max(1, ...acquisition.series.map((p) => p.total));
                        return acquisition.series.map((point) => {
                          const userHeight = Math.round((point.users / maxDaily) * 100);
                          const orgHeight = Math.round((point.organizations / maxDaily) * 100);
                          return (
                            <div
                              key={point.date}
                              title={`${point.date}: ${point.users} users, ${point.organizations} orgs`}
                              className="flex h-full flex-1 flex-col items-center justify-end gap-0.5"
                            >
                              <div className="flex w-full max-w-[14px] flex-col justify-end overflow-hidden rounded-t-sm" style={{ height: `${Math.max(4, userHeight + orgHeight)}%` }}>
                                {point.organizations > 0 && (
                                  <div className="w-full bg-sky-500" style={{ height: `${Math.round((point.organizations / Math.max(1, point.total)) * 100)}%` }} />
                                )}
                                {point.users > 0 && (
                                  <div className="w-full bg-[#173b70]" style={{ height: `${Math.round((point.users / Math.max(1, point.total)) * 100)}%` }} />
                                )}
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </div>

                  {/* Daily breakdown table (newest first) */}
                  <div className="mt-6 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="py-2 pr-3">Date (UTC)</th>
                          <th className="py-2 pr-3">New Users</th>
                          <th className="py-2 pr-3">vs Prev Day</th>
                          <th className="py-2 pr-3">New Orgs</th>
                          <th className="py-2 pr-3">vs Prev Day</th>
                          <th className="py-2">Daily Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {[...acquisition.series].reverse().map((point) => (
                          <tr key={point.date}>
                            <td className="py-2 pr-3 font-mono text-xs text-slate-700">{point.date}</td>
                            <td className="py-2 pr-3 font-medium text-slate-900">{point.users}</td>
                            <td className={`py-2 pr-3 text-xs font-medium ${deltaTone(point.usersDelta)}`}>
                              {formatDelta(point.usersDelta)}
                            </td>
                            <td className="py-2 pr-3 font-medium text-slate-900">{point.organizations}</td>
                            <td className={`py-2 pr-3 text-xs font-medium ${deltaTone(point.organizationsDelta)}`}>
                              {formatDelta(point.organizationsDelta)}
                            </td>
                            <td className="py-2 font-semibold text-slate-950">{point.total}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )}
        </section>
      </main>
    </SuperAdminShell>
  );
}
