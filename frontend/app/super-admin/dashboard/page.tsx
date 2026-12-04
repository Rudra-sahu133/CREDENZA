"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { SuperAdminShell } from "@/components/super-admin/super-admin-shell";
import { fetchPlatformActivity, fetchPlatformOverview } from "@/services/super-admin";
import type { PlatformActivityEvent, PlatformOverview } from "@/types/super-admin";

export default function SuperAdminDashboardPage() {
  const [overview, setOverview] = useState<PlatformOverview | null>(null);
  const [events, setEvents] = useState<PlatformActivityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, act] = await Promise.all([fetchPlatformOverview(), fetchPlatformActivity(10)]);
      setOverview(ov);
      setEvents(act.events);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load platform overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  return (
    <SuperAdminShell>
      <main className="mx-auto max-w-7xl">
        <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-800">Platform Control Center</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Overview</h1>
            <p className="mt-1 text-sm text-slate-500">Read-only database-driven platform metrics and monitoring.</p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void load()}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Refresh metrics
          </button>
        </header>

        {error && (
          <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {loading && !overview ? (
          <p role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading platform metrics…</p>
        ) : overview && (
          <>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-medium text-slate-500">Unique registered users</p>
                <p className="mt-2 text-3xl font-semibold text-slate-950">{overview.metrics.totalUsers}</p>
                <p className="mt-1 text-xs text-slate-500">{overview.metrics.usersWithPersonalWorkspace} with Personal Workspace</p>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-medium text-slate-500">Active organizations</p>
                <p className="mt-2 text-3xl font-semibold text-slate-950">{overview.metrics.totalActiveOrganizations}</p>
                <p className="mt-1 text-xs text-slate-500">{overview.metrics.totalActiveMemberships} active memberships</p>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-medium text-slate-500">Pending invitations</p>
                <p className="mt-2 text-3xl font-semibold text-amber-700">{overview.metrics.totalPendingInvitations}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {overview.invitationStats.accepted} accepted · {overview.invitationStats.rejected} rejected
                </p>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-medium text-slate-500">Credential &amp; workforce totals</p>
                <p className="mt-2 text-xl font-semibold text-slate-950">
                  {overview.metrics.aggregates.professionals} pros · {overview.metrics.aggregates.licenses} licenses
                </p>
                <p className="mt-1 text-xs text-slate-500">{overview.metrics.aggregates.certificates} certificates across platform</p>
              </article>
            </section>

            <section className="mt-6 grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900">Invitation status breakdown</h2>
                  <Link href="/super-admin/activity" className="text-xs font-semibold text-blue-800 hover:underline">View activity</Link>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                  <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">Pending</dt><dd className="mt-1 font-semibold">{overview.invitationStats.pending}</dd></div>
                  <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">Accepted</dt><dd className="mt-1 font-semibold text-emerald-700">{overview.invitationStats.accepted}</dd></div>
                  <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">Rejected</dt><dd className="mt-1 font-semibold text-red-700">{overview.invitationStats.rejected}</dd></div>
                  <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">Expired</dt><dd className="mt-1 font-semibold">{overview.invitationStats.expired}</dd></div>
                  <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">Revoked</dt><dd className="mt-1 font-semibold">{overview.invitationStats.revoked}</dd></div>
                </dl>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900">Recent platform activity</h2>
                  <div className="flex gap-3 text-xs font-semibold text-blue-800">
                    <Link href="/super-admin/organizations" className="hover:underline">Organizations</Link>
                    <Link href="/super-admin/users" className="hover:underline">Users</Link>
                  </div>
                </div>
                {events.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">No recent activity recorded.</p>
                ) : (
                  <ul className="mt-4 divide-y divide-slate-100 text-sm">
                    {events.slice(0, 6).map((item) => (
                      <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                        <span className="truncate text-slate-800">{item.summary}</span>
                        <span className="shrink-0 text-xs text-slate-500">{item.occurredAt ? item.occurredAt.slice(0, 10) : "—"}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </>
        )}
      </main>
    </SuperAdminShell>
  );
}
