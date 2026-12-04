"use client";

import { useCallback, useEffect, useState } from "react";
import { SuperAdminShell } from "@/components/super-admin/super-admin-shell";
import { fetchPlatformActivity, fetchPlatformOverview } from "@/services/super-admin";
import type { PlatformActivityEvent, PlatformOverview } from "@/types/super-admin";

export default function SuperAdminActivityPage() {
  const [overview, setOverview] = useState<PlatformOverview | null>(null);
  const [events, setEvents] = useState<PlatformActivityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, act] = await Promise.all([fetchPlatformOverview(), fetchPlatformActivity(30)]);
      setOverview(ov);
      setEvents(act.events);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load platform activity.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  return (
    <SuperAdminShell>
      <main className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-800">Platform Control Center</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Platform activity &amp; invitations</h1>
            <p className="mt-1 text-sm text-slate-500">Recent user registrations, organization creations, and invitation lifecycle events.</p>
          </div>
          <button type="button" disabled={loading} onClick={() => void load()} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">
            Refresh
          </button>
        </header>

        {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}

        {overview && (
          <section className="mb-6 grid gap-3 sm:grid-cols-5">
            {(
              [
                ["Pending", overview.invitationStats.pending],
                ["Accepted", overview.invitationStats.accepted],
                ["Rejected", overview.invitationStats.rejected],
                ["Expired", overview.invitationStats.expired],
                ["Revoked", overview.invitationStats.revoked],
              ] as const
            ).map(([label, count]) => (
              <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs text-slate-500">{label} invitations</p>
                <p className="mt-1 text-2xl font-semibold text-slate-950">{count}</p>
              </div>
            ))}
          </section>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Recent activity</h2>
          {loading ? (
            <p role="status" className="mt-4 text-sm text-slate-500">Loading activity…</p>
          ) : events.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No recent activity found.</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 text-sm">
              {events.map((event) => (
                <li key={event.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium text-slate-900">{event.summary}</p>
                    <p className="text-xs text-slate-500">{event.type} · {event.status}</p>
                  </div>
                  <span className="text-xs text-slate-500">{event.occurredAt ? event.occurredAt.slice(0, 10) : "—"}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </SuperAdminShell>
  );
}
