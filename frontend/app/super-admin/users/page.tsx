"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Dialog } from "@/components/common/dialog";
import { SuperAdminShell } from "@/components/super-admin/super-admin-shell";
import { fetchPlatformUserDetail, fetchPlatformUsers } from "@/services/super-admin";
import type { PlatformUserDetail, PlatformUserItem } from "@/types/super-admin";

export default function SuperAdminUsersPage() {
  const [items, setItems] = useState<PlatformUserItem[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<PlatformUserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchPlatformUsers({ page, limit: 20, q });
      setItems(result.users);
      setPagination(result.pagination);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load users.");
    } finally {
      setLoading(false);
    }
  }, [page, q]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function openDetail(id: string) {
    setDetailLoading(true);
    setError(null);
    try {
      setDetail(await fetchPlatformUserDetail(id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load user details.");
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
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Users</h1>
          <p className="mt-1 text-sm text-slate-500">Read-only registry of unique user accounts, Personal Workspaces, and organization memberships.</p>
        </header>

        {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <form onSubmit={submitSearch} className="flex flex-wrap gap-3 border-b border-slate-100 bg-slate-50/70 p-4">
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search user name or email"
              className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm"
            />
            <button type="submit" className="min-h-11 rounded-xl bg-[#173b70] px-5 text-sm font-semibold text-white">Search</button>
          </form>

          {loading ? (
            <p role="status" className="p-8 text-center text-sm text-slate-500">Loading users…</p>
          ) : items.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No users match this search.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-slate-500">
                    <th className="px-5 py-3">User</th>
                    <th className="px-4 py-3">Verified</th>
                    <th className="px-4 py-3">Personal Workspace</th>
                    <th className="px-4 py-3">Memberships (Active / Total)</th>
                    <th className="px-5 py-3">Registered</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((u) => (
                    <tr key={u.id} onClick={() => void openDetail(u.id)} className="cursor-pointer hover:bg-slate-50">
                      <td className="px-5 py-4 font-medium text-slate-900">
                        {u.name}
                        <span className="block text-xs font-normal text-slate-500">{u.email}</span>
                      </td>
                      <td className="px-4 py-4 text-xs">{u.emailVerified ? "Verified" : "Unverified"}</td>
                      <td className="px-4 py-4 text-xs">{u.personalWorkspaceStatus ?? "NOT_PROVISIONED"}</td>
                      <td className="px-4 py-4">{u.activeMembershipCount} / {u.totalMembershipCount}</td>
                      <td className="px-5 py-4 text-slate-500">{u.createdAt ? u.createdAt.slice(0, 10) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <footer className="flex items-center justify-between border-t border-slate-100 px-5 py-4 text-xs text-slate-500">
            <span>Total unique users: {pagination.total}</span>
            <div className="flex items-center gap-2">
              <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40">Previous</button>
              <span>Page {pagination.totalPages ? page : 0} of {pagination.totalPages}</span>
              <button type="button" disabled={page >= pagination.totalPages || loading} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40">Next</button>
            </div>
          </footer>
        </section>

        {(detail || detailLoading) && (
          <Dialog title={detail ? detail.user.name : "Loading user…"} onClose={() => setDetail(null)} size="large">
            {detailLoading && !detail ? (
              <p className="text-sm text-slate-500">Loading user details…</p>
            ) : detail && (
              <div className="space-y-5 text-sm">
                <div className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
                  <div><span className="text-xs text-slate-500">Email</span><p className="font-semibold">{detail.user.email}</p></div>
                  <div><span className="text-xs text-slate-500">Personal Workspace</span><p className="font-semibold">{detail.personalWorkspace ? `${detail.personalWorkspace.status} (${detail.personalWorkspace.id})` : "Not provisioned"}</p></div>
                </div>
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Organizations ({detail.organizations.length})</h3>
                  {detail.organizations.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">No organization memberships.</p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {detail.organizations.map((entry) => (
                        <li key={entry.membershipId} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                          <span>{entry.organization?.name ?? "Unknown organization"}</span>
                          <span className="text-xs text-slate-500">{entry.role} · {entry.status}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </Dialog>
        )}
      </main>
    </SuperAdminShell>
  );
}
