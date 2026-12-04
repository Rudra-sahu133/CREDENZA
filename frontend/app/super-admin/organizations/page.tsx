"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Dialog } from "@/components/common/dialog";
import { SuperAdminShell } from "@/components/super-admin/super-admin-shell";
import { fetchPlatformOrganizationDetail, fetchPlatformOrganizations } from "@/services/super-admin";
import type { PlatformOrganizationDetail, PlatformOrganizationItem } from "@/types/super-admin";

export default function SuperAdminOrganizationsPage() {
  const [items, setItems] = useState<PlatformOrganizationItem[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<PlatformOrganizationDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchPlatformOrganizations({ page, limit: 20, q, status });
      setItems(result.organizations);
      setPagination(result.pagination);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load organizations.");
    } finally {
      setLoading(false);
    }
  }, [page, q, status]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function openDetail(id: string) {
    setDetailLoading(true);
    setError(null);
    try {
      setDetail(await fetchPlatformOrganizationDetail(id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load organization details.");
    } finally {
      setDetailLoading(false);
    }
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setQ(searchInput.trim());
  }

  return (
    <SuperAdminShell>
      <main className="mx-auto max-w-7xl">
        <header className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-800">Platform Control Center</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Organizations</h1>
          <p className="mt-1 text-sm text-slate-500">Read-only directory of tenant organizations, memberships, and aggregate counts.</p>
        </header>

        {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <form onSubmit={submitSearch} className="grid gap-3 border-b border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-3">
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search organization name, slug, industry"
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm"
            />
            <select
              value={status}
              onChange={(e) => { setStatus(e.target.value); setPage(1); }}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="PROVISIONING">Provisioning</option>
            </select>
            <button type="submit" className="min-h-11 rounded-xl bg-[#173b70] px-4 text-sm font-semibold text-white">Search</button>
          </form>

          {loading ? (
            <p role="status" className="p-8 text-center text-sm text-slate-500">Loading organizations…</p>
          ) : items.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No organizations match this filter.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-slate-500">
                    <th className="px-5 py-3">Organization</th>
                    <th className="px-4 py-3">Creator</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Members (Active / Total)</th>
                    <th className="px-5 py-3">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((org) => (
                    <tr key={org.id} onClick={() => void openDetail(org.id)} className="cursor-pointer hover:bg-slate-50">
                      <td className="px-5 py-4 font-medium text-slate-900">
                        {org.name}
                        <span className="block text-xs font-normal text-slate-500">{org.slug}</span>
                      </td>
                      <td className="px-4 py-4 text-slate-600">{org.creator ? `${org.creator.name} (${org.creator.email})` : "—"}</td>
                      <td className="px-4 py-4"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold">{org.status}</span></td>
                      <td className="px-4 py-4 text-slate-700">{org.activeMemberCount} / {org.totalMemberCount}</td>
                      <td className="px-5 py-4 text-slate-500">{org.createdAt ? org.createdAt.slice(0, 10) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <footer className="flex items-center justify-between border-t border-slate-100 px-5 py-4 text-xs text-slate-500">
            <span>Total: {pagination.total}</span>
            <div className="flex items-center gap-2">
              <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40">Previous</button>
              <span>Page {pagination.totalPages ? page : 0} of {pagination.totalPages}</span>
              <button type="button" disabled={page >= pagination.totalPages || loading} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40">Next</button>
            </div>
          </footer>
        </section>

        {(detail || detailLoading) && (
          <Dialog title={detail ? detail.organization.name : "Loading organization…"} onClose={() => setDetail(null)} size="large">
            {detailLoading && !detail ? (
              <p className="text-sm text-slate-500">Loading organization details…</p>
            ) : detail && (
              <div className="space-y-5 text-sm">
                <div className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
                  <div><span className="text-xs text-slate-500">Status</span><p className="font-semibold">{detail.organization.status}</p></div>
                  <div><span className="text-xs text-slate-500">Workspace status</span><p className="font-semibold">{detail.organization.workspace?.status ?? "NOT_PROVISIONED"}</p></div>
                  <div><span className="text-xs text-slate-500">Memberships vs unique users</span><p className="font-semibold">{detail.memberCounts.active} active memberships ({detail.memberCounts.uniqueActiveUsers} unique users)</p></div>
                  <div><span className="text-xs text-slate-500">Aggregates</span><p className="font-semibold">{detail.aggregates.professionals} pros · {detail.aggregates.licenses} licenses · {detail.aggregates.certificates} certs</p></div>
                </div>
                {(["ORG_ADMIN", "OPERATIONS", "STAFF"] as const).map((roleKey) => (
                  <div key={roleKey}>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">{roleKey} ({detail.membersByRole[roleKey].length})</h3>
                    {detail.membersByRole[roleKey].length === 0 ? (
                      <p className="mt-1 text-xs text-slate-400">None</p>
                    ) : (
                      <ul className="mt-2 space-y-1.5">
                        {detail.membersByRole[roleKey].map((m) => (
                          <li key={m.membershipId} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                            <span>{m.user ? `${m.user.name} (${m.user.email})` : "Unknown user"}</span>
                            <span className="text-xs text-slate-500">{m.status}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Dialog>
        )}
      </main>
    </SuperAdminShell>
  );
}
