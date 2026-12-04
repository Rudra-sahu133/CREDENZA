"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { Dialog } from "@/components/common/dialog";
import { LicenseDetails } from "@/components/licenses/license-details";
import { LicenseForm } from "@/components/licenses/license-form";
import { displayUtcDate, ExpiryBadge, LicenseStatusBadge } from "@/components/licenses/license-badges";
import { useAuth } from "@/hooks/use-auth";
import { fetchCurrentWorkspace, isStaleWorkspaceError, WorkspaceApiError } from "@/services/workspaces";
import { archiveLicense, createLicense, getLicense, LicenseApiError, listActiveProfessionalOptions, listLicenses, renewLicense, updateLicense } from "@/services/licenses";
import type { ActiveProfessionalOption, License, LicenseExpiryState, LicenseInput, LicenseSortField, LicenseStatusFilter } from "@/types/license";
import type { WorkspaceContextRole, WorkspaceType } from "@/types/workspace";

const PAGE_SIZE = 20;
type DialogState = { kind: "create" } | { kind: "edit"; license: License } | { kind: "details"; license: License } | { kind: "renew"; license: License } | { kind: "archive"; license: License } | null;
type CountState = { expired: number; dueSoon: number; valid: number };

function errorMessage(cause: unknown, fallback: string): string {
  if (!(cause instanceof LicenseApiError)) return cause instanceof Error ? cause.message : fallback;
  const messages: Record<string, string> = {
    LICENSE_ALREADY_EXISTS: "A license with this type, number, and jurisdiction already exists.",
    PROFESSIONAL_NOT_FOUND: "The selected professional could not be found in this organization.",
    PROFESSIONAL_INACTIVE: "Licenses can only be assigned to an active professional.",
    LICENSE_INACTIVE: "Archived licenses are read-only.",
    INVALID_RENEWAL_DATE: "The new expiry date must be after the current expiry date.",
    LICENSE_CHANGED: "This license changed while you were working. Reload it and try again.",
    RENEWAL_LIMIT_REACHED: "This license has reached its renewal history limit.",
    LICENSE_WRITE_FORBIDDEN: "Your organization role does not allow this action.",
    ORG_ADMIN_REQUIRED: "Only an Organization Admin can archive licenses.",
  };
  return messages[cause.code ?? ""] ?? (cause.status === 400 ? cause.message || "Check the entered information." : cause.message || fallback);
}

export default function LicensesPage() {
  const auth = useAuth();
  const router = useRouter();
  const [contextLoading, setContextLoading] = useState(true);
  const [organizationName, setOrganizationName] = useState("");
  const [workspaceType, setWorkspaceType] = useState<WorkspaceType | null>(null);
  const [role, setRole] = useState<WorkspaceContextRole | null>(null);
  const [contextError, setContextError] = useState<string | null>(null);
  const [licenses, setLicenses] = useState<License[]>([]);
  const [professionals, setProfessionals] = useState<ActiveProfessionalOption[]>([]);
  const [professionalsLoading, setProfessionalsLoading] = useState(false);
  const [professionalOptionsError, setProfessionalOptionsError] = useState<string | null>(null);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [professionalId, setProfessionalId] = useState("");
  const [status, setStatus] = useState<LicenseStatusFilter>("ACTIVE_AND_PENDING");
  const [expiryState, setExpiryState] = useState<LicenseExpiryState | "">("");
  const [sortBy, setSortBy] = useState<LicenseSortField>("expiryDate");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [refreshKey, setRefreshKey] = useState(0);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [counts, setCounts] = useState<CountState | null>(null);
  const [countsLoading, setCountsLoading] = useState(false);
  const [countsError, setCountsError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [dialogLoading, setDialogLoading] = useState(false);
  const [dialogSubmitting, setDialogSubmitting] = useState(false);
  const [renewDate, setRenewDate] = useState("");
  const [renewNotes, setRenewNotes] = useState("");

  useEffect(() => {
    if (auth.status === "unauthenticated") { router.replace("/login"); return; }
    if (auth.status !== "authenticated") return;
    let active = true;
    void fetchCurrentWorkspace().then((current) => {
      if (!active) return;
      setOrganizationName(current.workspace.name);
      setWorkspaceType(current.workspace.type);
      setRole(current.contextRole);
      setContextError(null);
    }).catch((cause: unknown) => {
      if (!active) return;
      if (cause instanceof WorkspaceApiError && cause.status === 401) router.replace("/login");
      else if (isStaleWorkspaceError(cause)) router.replace("/organizations/select");
      else setContextError(cause instanceof Error ? cause.message : "Unable to verify workspace access.");
    }).finally(() => { if (active) setContextLoading(false); });
    return () => { active = false; };
  }, [auth.status, router]);

  const handleAccessError = useCallback((cause: unknown): boolean => {
    if (cause instanceof LicenseApiError && cause.status === 401) { router.replace("/login"); return true; }
    if (cause instanceof LicenseApiError && ["ACTIVE_ORGANIZATION_REQUIRED", "ORGANIZATION_ACCESS_DENIED", "ORGANIZATION_MEMBERSHIP_REQUIRED", "ACTIVE_WORKSPACE_REQUIRED", "WORKSPACE_CONTEXT_STALE", "WORKSPACE_CONTEXT_INVALID", "WORKSPACE_ACCESS_DENIED", "WORKSPACE_NOT_FOUND"].includes(cause.code ?? "")) { router.replace("/organizations/select"); return true; }
    return false;
  }, [router]);

  useEffect(() => {
    if (contextLoading || !role) return;
    let active = true;
    const controller = new AbortController();
    void Promise.resolve().then(async () => {
      setListLoading(true); setListError(null);
      try {
        const result = await listLicenses({ search, professionalId: professionalId || undefined, status, expiryState: expiryState || undefined, page, limit: PAGE_SIZE, sortBy, sortOrder }, controller.signal);
        if (!active) return;
        if (result.pagination.totalPages > 0 && page > result.pagination.totalPages) { setPage(result.pagination.totalPages); return; }
        setLicenses(result.licenses); setPagination(result.pagination);
      } catch (cause) {
        if (!active || (cause instanceof DOMException && cause.name === "AbortError")) return;
        if (!handleAccessError(cause)) setListError(errorMessage(cause, "Unable to load licenses."));
      } finally { if (active) setListLoading(false); }
    });
    return () => { active = false; controller.abort(); };
  }, [contextLoading, expiryState, handleAccessError, page, professionalId, refreshKey, role, search, sortBy, sortOrder, status]);

  useEffect(() => {
    if (contextLoading || !role) return;
    let active = true;
    const controller = new AbortController();
    void Promise.resolve().then(async () => {
      if (!active) return;
      setCountsLoading(true); setCountsError(null);
      const entries = await Promise.all(([ ["expired", "EXPIRED"], ["dueSoon", "DUE_SOON"], ["valid", "VALID"] ] as const).map(async ([key, expiry]) => {
        const result = await listLicenses({ expiryState: expiry, limit: 1 }, controller.signal);
        return [key, result.pagination.total] as const;
      }));
      if (active) setCounts(Object.fromEntries(entries) as CountState);
    }).catch((cause: unknown) => {
      if (active && !(cause instanceof DOMException && cause.name === "AbortError")) {
        if (!handleAccessError(cause)) setCountsError(errorMessage(cause, "Unable to load license counts."));
      }
    }).finally(() => { if (active) setCountsLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [contextLoading, handleAccessError, refreshKey, role]);

  useEffect(() => {
    if (contextLoading || !role) return;
    let active = true;
    const controller = new AbortController();
    void Promise.resolve().then(async () => {
      if (!active) return;
      setProfessionalsLoading(true); setProfessionalOptionsError(null);
      try { setProfessionals(await listActiveProfessionalOptions(controller.signal)); }
      catch (cause) {
        if (active && !(cause instanceof DOMException && cause.name === "AbortError") && !handleAccessError(cause)) setProfessionalOptionsError(errorMessage(cause, "Unable to load active professionals."));
      } finally { if (active) setProfessionalsLoading(false); }
    });
    return () => { active = false; controller.abort(); };
  }, [contextLoading, handleAccessError, role]);

  async function loadProfessionalOptions() {
    setProfessionalsLoading(true); setProfessionalOptionsError(null);
    try { setProfessionals(await listActiveProfessionalOptions()); }
    catch (cause) { if (!handleAccessError(cause)) setProfessionalOptionsError(errorMessage(cause, "Unable to load active professionals.")); }
    finally { setProfessionalsLoading(false); }
  }

  function closeDialog() { setDialog(null); setDialogError(null); setDialogLoading(false); }
  async function openDetails(license: License) {
    setDialog({ kind: "details", license }); setDialogLoading(true); setDialogError(null);
    try { const result = await getLicense(license.id); setDialog((current) => current?.kind === "details" ? { kind: "details", license: result.license } : current); }
    catch (cause) { if (!handleAccessError(cause)) setDialogError(errorMessage(cause, "Unable to load license details.")); }
    finally { setDialogLoading(false); }
  }

  async function saveLicense(input: LicenseInput) {
    if (!dialog || (dialog.kind !== "create" && dialog.kind !== "edit")) return;
    setDialogSubmitting(true); setDialogError(null);
    try {
      if (dialog.kind === "create") await createLicense(input);
      else await updateLicense(dialog.license.id, input);
      closeDialog(); setNotice(dialog.kind === "create" ? "License added." : "License changes saved."); setPage(1); setRefreshKey((v) => v + 1);
    } catch (cause) { if (!handleAccessError(cause)) setDialogError(errorMessage(cause, "Unable to save license.")); }
    finally { setDialogSubmitting(false); }
  }

  async function submitRenewal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (dialog?.kind !== "renew") return;
    if (!renewDate || renewDate <= dialog.license.expiryDate.slice(0, 10)) { setDialogError("The new expiry date must be after the current expiry date."); return; }
    setDialogSubmitting(true); setDialogError(null);
    try { await renewLicense(dialog.license.id, { newExpiryDate: renewDate, ...(renewNotes.trim() ? { notes: renewNotes.trim() } : {}) }); closeDialog(); setNotice("License renewed."); setRefreshKey((v) => v + 1); }
    catch (cause) { if (!handleAccessError(cause)) setDialogError(errorMessage(cause, "Unable to renew license.")); }
    finally { setDialogSubmitting(false); }
  }

  async function confirmArchive(license: License) {
    setDialogSubmitting(true); setDialogError(null);
    try { await archiveLicense(license.id); closeDialog(); setNotice("License archived."); setRefreshKey((v) => v + 1); }
    catch (cause) { if (!handleAccessError(cause)) setDialogError(errorMessage(cause, "Unable to archive license.")); }
    finally { setDialogSubmitting(false); }
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setPage(1); setSearch(searchInput.trim()); }

  const canWrite = role === "PERSONAL_OWNER" || role === "ORG_ADMIN" || role === "OPERATIONS";
  const canArchive = role === "PERSONAL_OWNER" || role === "ORG_ADMIN";
  const pageLoading = auth.status === "loading" || contextLoading || (auth.status === "authenticated" && !role && !contextError);
  const startDialog = async () => { setDialogError(null); setProfessionalOptionsError(null); setProfessionals([]); setDialog({ kind: "create" }); await loadProfessionalOptions(); };

  if (auth.status === "error") return <main className="grid min-h-screen place-items-center bg-[#f4f7fb] p-6"><section className="w-full max-w-md rounded-2xl bg-white p-7 shadow-sm"><h1 className="text-lg font-semibold">Sign-in check failed</h1><p role="alert" className="mt-2 text-sm text-slate-600">{auth.error}</p><button type="button" onClick={() => void auth.refresh()} className="mt-5 rounded-xl bg-[#173b70] px-4 py-2.5 text-sm font-semibold text-white">Try again</button></section></main>;
  if (pageLoading) return <main className="grid min-h-screen place-items-center bg-[#f4f7fb] text-sm text-slate-600" role="status">Loading your organization...</main>;

  return <AppShell organizationName={organizationName} workspaceType={workspaceType} userName={auth.user?.name ?? "Account"} role={role ?? "Member"} onSignOut={async () => { await auth.signOut(); router.replace("/login"); }}>
    <main className="mx-auto max-w-7xl">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-800">Credentials</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Licenses</h1><p className="mt-2 text-sm text-slate-500">Track professional licenses for {organizationName}.</p></div>{canWrite && <button type="button" onClick={() => void startDialog()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#173b70] px-4 text-sm font-semibold text-white hover:bg-[#10264a]">+ Add license</button>}</header>
      {contextError && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{contextError}</div>}
      {listError && <div role="alert" className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"><span>{listError}</span><button type="button" onClick={() => setRefreshKey((v) => v + 1)} className="font-semibold underline">Retry</button></div>}
      {professionalOptionsError && <div role="alert" className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"><span>{professionalOptionsError}</span><button type="button" onClick={() => void loadProfessionalOptions()} className="font-semibold underline">Retry professional list</button></div>}
      {notice && <div role="status" className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"><span>{notice}</span><button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notice">×</button></div>}

      <section className="mb-5"><h2 className="sr-only">License expiry summary</h2>{countsError && <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{countsError}<button type="button" onClick={() => setRefreshKey((v) => v + 1)} className="font-semibold underline">Retry counts</button></div>}<div className="grid gap-3 sm:grid-cols-3">{([['expired', 'Expired', 'EXPIRED', 'text-red-700'], ['dueSoon', 'Due in 30 days', 'DUE_SOON', 'text-amber-700'], ['valid', 'Valid', 'VALID', 'text-emerald-700']] as const).map(([key, label, filter, color]) => <button key={key} type="button" onClick={() => { setExpiryState(expiryState === filter ? '' : filter); setPage(1); }} className={`rounded-2xl border bg-white p-5 text-left shadow-sm transition hover:border-slate-300 ${expiryState === filter ? 'border-blue-700 ring-2 ring-blue-100' : 'border-slate-200'}`}><span className="text-sm font-medium text-slate-500">{label}</span><span className={`mt-2 block text-3xl font-semibold ${color}`}>{countsLoading || counts === null ? <span className="text-xl text-slate-400">{countsError ? '—' : '…'}</span> : counts[key]}</span></button>)}</div></section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-5"><div><h2 className="text-base font-semibold text-slate-900">License directory</h2><p className="mt-1 text-sm text-slate-500">{pagination.total} {pagination.total === 1 ? 'license' : 'licenses'}</p></div>{listLoading && <span role="status" className="text-xs text-slate-500">Updating list…</span>}</div>
        <form onSubmit={submitSearch} className="grid grid-cols-1 gap-3 border-b border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          <label><span className="sr-only">Search licenses</span><input type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search number, type, authority" className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm" /></label>
          <label><span className="sr-only">Filter by professional</span><select value={professionalId} onChange={(e) => { setProfessionalId(e.target.value); setPage(1); }} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"><option value="">All professionals</option>{professionals.map((person) => <option key={person.id} value={person.id}>{person.lastName}, {person.firstName}</option>)}</select></label>
          <label><span className="sr-only">Filter by status</span><select value={status} onChange={(e) => { setStatus(e.target.value as LicenseStatusFilter); setPage(1); }} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"><option value="ACTIVE_AND_PENDING">Active and pending</option><option value="ACTIVE">Active</option><option value="PENDING_RENEWAL">Pending renewal</option><option value="INACTIVE">Archived</option><option value="ALL">All statuses</option></select></label>
          <label><span className="sr-only">Filter by expiry</span><select value={expiryState} onChange={(e) => { setExpiryState(e.target.value as LicenseExpiryState | ''); setPage(1); }} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"><option value="">All expiry states</option><option value="VALID">Valid</option><option value="DUE_SOON">Due soon</option><option value="EXPIRED">Expired</option></select></label>
          <label><span className="sr-only">Sort by</span><select value={sortBy} onChange={(e) => setSortBy(e.target.value as LicenseSortField)} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"><option value="expiryDate">Expiry date</option><option value="issueDate">Issue date</option><option value="licenseType">License type</option><option value="createdAt">Date added</option><option value="status">Status</option></select></label>
          <label><span className="sr-only">Sort direction</span><select value={sortOrder} onChange={(e) => setSortOrder(e.target.value as 'asc' | 'desc')} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"><option value="asc">Ascending</option><option value="desc">Descending</option></select></label>
          <button type="submit" className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700">Search</button>
        </form>
        {listLoading && licenses.length === 0 ? <div role="status" className="p-10 text-center text-sm text-slate-500">Loading licenses…</div> : !listLoading && listError && licenses.length === 0 ? <div className="px-5 py-14 text-center"><h3 className="text-sm font-semibold text-slate-900">Licenses could not be loaded</h3><button type="button" onClick={() => setRefreshKey((v) => v + 1)} className="mt-3 text-sm font-semibold text-blue-800 underline">Retry</button></div> : !listLoading && licenses.length === 0 ? <div className="px-5 py-16 text-center"><h3 className="text-base font-semibold text-slate-900">No licenses found</h3><p className="mt-2 text-sm text-slate-500">Try changing your filters or add a license.</p>{canWrite && <button type="button" onClick={() => void startDialog()} className="mt-5 rounded-xl bg-[#173b70] px-4 py-2.5 text-sm font-semibold text-white">Add license</button>}</div> : <>
          <div className="space-y-3 p-4 md:hidden">{licenses.map((license) => <article key={license.id} onClick={() => void openDetails(license)} className="cursor-pointer rounded-xl border border-slate-200 p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold text-slate-900">{license.licenseType} · {license.licenseNumber}</p><p className="mt-1 text-sm text-slate-500">{license.professional ? `${license.professional.firstName} ${license.professional.lastName}` : 'Professional unavailable'}</p></div><LicenseStatusBadge status={license.status} /></div><div className="mt-3 flex flex-wrap items-end justify-between gap-3"><span className="text-xs text-slate-500">{license.jurisdiction} · Expires {displayUtcDate(license.expiryDate)}</span><ExpiryBadge state={license.expiryState} daysUntilExpiry={license.daysUntilExpiry} /></div><div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3" onClick={(e) => e.stopPropagation()}>{canWrite && license.status !== 'INACTIVE' && <><button type="button" onClick={() => { setDialogError(null); setDialog({ kind: 'edit', license }); }} className="text-xs font-semibold text-slate-700">Edit</button><button type="button" onClick={() => { setDialogError(null); setRenewDate(''); setRenewNotes(''); setDialog({ kind: 'renew', license }); }} className="text-xs font-semibold text-blue-800">Renew</button></>}{canArchive && license.status !== 'INACTIVE' && <button type="button" onClick={() => { setDialogError(null); setDialog({ kind: 'archive', license }); }} className="text-xs font-semibold text-red-700">Archive</button>}</div></article>)}</div>
          <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[1050px] border-collapse text-left text-sm"><thead><tr className="text-[11px] uppercase tracking-[0.12em] text-slate-500"><th className="px-5 py-3">Professional</th><th className="px-4 py-3">License</th><th className="px-4 py-3">Number</th><th className="px-4 py-3">Jurisdiction</th><th className="px-4 py-3">Authority</th><th className="px-4 py-3">Expiry</th><th className="px-4 py-3">Status</th><th className="px-5 py-3 text-right">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{licenses.map((license) => <tr key={license.id} className="cursor-pointer hover:bg-slate-50" onClick={() => void openDetails(license)}><td className="px-5 py-4">{license.professional ? `${license.professional.firstName} ${license.professional.lastName}` : 'Professional unavailable'}</td><td className="px-4 py-4 font-medium">{license.licenseType}</td><td className="px-4 py-4">{license.licenseNumber}</td><td className="px-4 py-4">{license.jurisdiction}</td><td className="px-4 py-4">{license.issuingAuthority}</td><td className="px-4 py-4"><div className="space-y-1"><span className="block text-xs text-slate-700">{displayUtcDate(license.expiryDate)}</span><ExpiryBadge state={license.expiryState} daysUntilExpiry={license.daysUntilExpiry} /></div></td><td className="px-4 py-4"><LicenseStatusBadge status={license.status} /></td><td className="px-5 py-4" onClick={(e) => e.stopPropagation()}><div className="flex justify-end gap-3">{canWrite && license.status !== 'INACTIVE' && <><button type="button" onClick={() => { setDialogError(null); setDialog({ kind: 'edit', license }); }} className="text-xs font-semibold text-slate-700">Edit</button><button type="button" onClick={() => { setDialogError(null); setRenewDate(''); setRenewNotes(''); setDialog({ kind: 'renew', license }); }} className="text-xs font-semibold text-blue-800">Renew</button></>}{canArchive && license.status !== 'INACTIVE' && <button type="button" onClick={() => { setDialogError(null); setDialog({ kind: 'archive', license }); }} className="text-xs font-semibold text-red-700">Archive</button>}</div></td></tr>)}</tbody></table></div>
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4"><p className="text-xs text-slate-500">Showing {pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}–{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}</p><div className="flex items-center gap-2"><button type="button" disabled={page <= 1 || listLoading} onClick={() => setPage((v) => v - 1)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs disabled:opacity-40">Previous</button><span className="text-xs text-slate-500">Page {pagination.totalPages === 0 ? 0 : page} of {pagination.totalPages}</span><button type="button" disabled={page >= pagination.totalPages || listLoading} onClick={() => setPage((v) => v + 1)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs disabled:opacity-40">Next</button></div></footer>
        </>}
      </section>
    </main>

    {dialog?.kind === "create" && <Dialog title="Add license" onClose={closeDialog} size="large">{professionalsLoading ? <p role="status" className="py-10 text-center text-sm text-slate-500">Loading active professionals…</p> : professionalOptionsError ? <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{professionalOptionsError}<button type="button" onClick={() => void loadProfessionalOptions()} className="ml-2 font-semibold underline">Retry</button></div> : professionals.length === 0 ? <div className="rounded-xl bg-slate-50 p-5 text-sm text-slate-600">Add an active professional before creating a license. <Link href="/professionals" className="font-semibold text-blue-800 underline">Open Professionals</Link></div> : <LicenseForm professionals={professionals} submitting={dialogSubmitting} error={dialogError} onCancel={closeDialog} onSave={saveLicense} />}</Dialog>}
    {dialog?.kind === "edit" && <Dialog title="Edit license" onClose={closeDialog} size="large"><p className="-mt-3 mb-5 text-sm text-slate-500">Update {dialog.license.licenseType} {dialog.license.licenseNumber}.</p><LicenseForm key={dialog.license.id} license={dialog.license} professionals={[]} submitting={dialogSubmitting} error={dialogError} onCancel={closeDialog} onSave={saveLicense} /></Dialog>}
    {dialog?.kind === "details" && <Dialog title="License details" onClose={closeDialog} size="large">{dialogLoading ? <p role="status" className="py-10 text-center text-sm text-slate-500">Loading license details…</p> : dialogError ? <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{dialogError}</p> : <LicenseDetails license={dialog.license} />}</Dialog>}
    {dialog?.kind === "renew" && <Dialog title="Renew license" onClose={closeDialog}><p className="-mt-3 mb-4 text-sm text-slate-500">Current expiry: {displayUtcDate(dialog.license.expiryDate)}</p><form onSubmit={(e) => void submitRenewal(e)} className="space-y-4">{dialogError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{dialogError}</p>}<label className="block text-sm font-medium text-slate-700">New expiry date<input required type="date" min={displayUtcDate(dialog.license.expiryDate)} value={renewDate} onChange={(e) => setRenewDate(e.target.value)} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm" /></label><label className="block text-sm font-medium text-slate-700">Notes (optional)<textarea maxLength={500} rows={3} value={renewNotes} onChange={(e) => setRenewNotes(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-sm" /></label><div className="flex justify-end gap-3"><button type="button" disabled={dialogSubmitting} onClick={closeDialog} className="rounded-xl border border-slate-300 px-4 py-2 text-sm">Cancel</button><button type="submit" disabled={dialogSubmitting} className="rounded-xl bg-[#173b70] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{dialogSubmitting ? "Renewing…" : "Renew license"}</button></div></form></Dialog>}
    {dialog?.kind === "archive" && <Dialog title="Archive license" onClose={closeDialog}><p className="text-sm leading-6 text-slate-600">Archive <strong>{dialog.license.licenseType} {dialog.license.licenseNumber}</strong>? It will remain available in archived records.</p>{dialogError && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{dialogError}</p>}<div className="mt-6 flex justify-end gap-3"><button type="button" disabled={dialogSubmitting} onClick={closeDialog} className="rounded-xl border border-slate-300 px-4 py-2 text-sm">Cancel</button><button type="button" disabled={dialogSubmitting} onClick={() => void confirmArchive(dialog.license)} className="rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{dialogSubmitting ? "Archiving…" : "Archive license"}</button></div></Dialog>}
  </AppShell>;
}
