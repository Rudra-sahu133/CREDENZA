"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { Dialog } from "@/components/common/dialog";
import { ProfessionalDetails } from "@/components/professionals/professional-details";
import { ProfessionalForm } from "@/components/professionals/professional-form";
import { ProfessionalStatusBadge } from "@/components/professionals/professional-status-badge";
import { useAuth } from "@/hooks/use-auth";
import { fetchCurrentWorkspace, isStaleWorkspaceError, WorkspaceApiError } from "@/services/workspaces";
import { archiveProfessional, createProfessional, getProfessional, listProfessionals, ProfessionalApiError, restoreProfessional, updateProfessional } from "@/services/professionals";
import type { WorkspaceContextRole, WorkspaceType } from "@/types/workspace";
import type { Profession, Professional, ProfessionalInput, ProfessionalSortField, ProfessionalStatusFilter } from "@/types/professional";

const PAGE_SIZE = 20;
type DialogState =
  | { kind: "create" }
  | { kind: "edit"; professional: Professional }
  | { kind: "details"; professionalId: string }
  | { kind: "archive"; professional: Professional }
  | { kind: "restore"; professional: Professional }
  | null;

function displayApiError(cause: unknown, fallback: string): string {
  if (!(cause instanceof ProfessionalApiError)) return cause instanceof Error ? cause.message : fallback;
  if (cause.code === "EMPLOYEE_ID_TAKEN") return "That employee ID is already assigned to another professional in this organization.";
  if (cause.code === "PROFESSIONAL_WRITE_FORBIDDEN" || cause.code === "ORG_ADMIN_REQUIRED") return "Your organization role does not allow this action.";
  if (cause.status === 400) return cause.message || "Check the entered information and try again.";
  if (cause.status === 404) return "This professional could not be found in your active organization. Refresh the list and try again.";
  if (cause.status === 409) return cause.message;
  if (cause.status === 403) return cause.message || "You do not have access to this organization.";
  return cause.message || fallback;
}

export default function ProfessionalsPage() {
  const auth = useAuth();
  const router = useRouter();
  const [contextLoading, setContextLoading] = useState(true);
  const [organizationName, setOrganizationName] = useState("");
  const [workspaceType, setWorkspaceType] = useState<WorkspaceType | null>(null);
  const [role, setRole] = useState<WorkspaceContextRole | null>(null);
  const [contextError, setContextError] = useState<string | null>(null);

  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<ProfessionalStatusFilter>("ACTIVE");
  const [profession, setProfession] = useState<Profession | "">("");
  const [sortBy, setSortBy] = useState<ProfessionalSortField>("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [dialog, setDialog] = useState<DialogState>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [dialogLoading, setDialogLoading] = useState(false);
  const [dialogSubmitting, setDialogSubmitting] = useState(false);
  const [detailProfessional, setDetailProfessional] = useState<Professional | null>(null);
  const detailRequest = useRef(0);

  useEffect(() => {
    if (auth.status === "unauthenticated") {
      router.replace("/login");
      return;
    }
    if (auth.status !== "authenticated") return;
    let active = true;
    void Promise.resolve().then(async () => {
      try {
        const current = await fetchCurrentWorkspace();
        if (!active) return;
        setOrganizationName(current.workspace.name);
        setWorkspaceType(current.workspace.type);
        setRole(current.contextRole);
        setContextError(null);
      } catch (cause) {
        if (!active) return;
        if (cause instanceof WorkspaceApiError && cause.status === 401) router.replace("/login");
        else if (isStaleWorkspaceError(cause)) router.replace("/organizations/select");
        else setContextError(cause instanceof Error ? cause.message : "Unable to verify workspace access.");
      } finally {
        if (active) setContextLoading(false);
      }
    });
    return () => { active = false; };
  }, [auth.status, router]);

  const handleSessionOrAccessError = useCallback((cause: unknown): boolean => {
    if (cause instanceof ProfessionalApiError && cause.status === 401) {
      setListError("Your session has expired. Redirecting you to sign in...");
      router.replace("/login");
      return true;
    }
    if (cause instanceof ProfessionalApiError && ["ACTIVE_ORGANIZATION_REQUIRED", "ORGANIZATION_ACCESS_DENIED", "ORGANIZATION_MEMBERSHIP_REQUIRED", "ACTIVE_WORKSPACE_REQUIRED", "WORKSPACE_CONTEXT_STALE", "WORKSPACE_CONTEXT_INVALID", "WORKSPACE_ACCESS_DENIED", "WORKSPACE_NOT_FOUND"].includes(cause.code ?? "")) {
      setListError("Your workspace access needs attention. Choose an available workspace to continue.");
      router.replace("/organizations/select");
      return true;
    }
    return false;
  }, [router]);

  useEffect(() => {
    if (contextLoading || !role) return;
    let active = true;
    const abortController = new AbortController();
    void Promise.resolve().then(async () => {
      setListLoading(true);
      setListError(null);
      try {
        const result = await listProfessionals({ q: search, status, profession: profession || undefined, page, limit: PAGE_SIZE, sortBy, sortOrder }, abortController.signal);
        if (!active) return;
        if (result.pagination.totalPages > 0 && page > result.pagination.totalPages) {
          setPage(result.pagination.totalPages);
          return;
        }
        if (result.pagination.totalPages === 0 && page !== 1) {
          setPage(1);
          return;
        }
        setProfessionals(result.professionals);
        setPagination(result.pagination);
      } catch (cause) {
        if (!active || (cause instanceof DOMException && cause.name === "AbortError")) return;
        if (!handleSessionOrAccessError(cause)) setListError(displayApiError(cause, "Unable to load professionals."));
      } finally {
        if (active) setListLoading(false);
      }
    });
    return () => { active = false; abortController.abort(); };
  }, [contextLoading, handleSessionOrAccessError, page, profession, refreshKey, role, search, sortBy, sortOrder, status]);

  function closeDialog() {
    detailRequest.current += 1;
    setDialog(null);
    setDialogError(null);
    setDialogLoading(false);
    setDetailProfessional(null);
  }

  async function openDetails(professional: Professional) {
    const requestId = ++detailRequest.current;
    setDialog({ kind: "details", professionalId: professional.id });
    setDialogLoading(true);
    setDialogError(null);
    setDetailProfessional(null);
    try {
      const result = await getProfessional(professional.id);
      if (detailRequest.current === requestId) setDetailProfessional(result.professional);
    } catch (cause) {
      if (detailRequest.current !== requestId) return;
      if (!handleSessionOrAccessError(cause)) setDialogError(displayApiError(cause, "Unable to load professional details."));
    } finally {
      if (detailRequest.current === requestId) setDialogLoading(false);
    }
  }

  async function saveProfessional(input: ProfessionalInput) {
    if (!dialog || (dialog.kind !== "create" && dialog.kind !== "edit")) return;
    setDialogSubmitting(true);
    setDialogError(null);
    try {
      if (dialog.kind === "create") await createProfessional(input);
      else await updateProfessional(dialog.professional.id, input);
      const wasCreate = dialog.kind === "create";
      closeDialog();
      setNotice(wasCreate ? "Professional added." : "Professional changes saved.");
      setPage(1);
      setRefreshKey((value) => value + 1);
    } catch (cause) {
      if (!handleSessionOrAccessError(cause)) setDialogError(displayApiError(cause, "Unable to save professional."));
    } finally { setDialogSubmitting(false); }
  }

  async function confirmArchive(professional: Professional) {
    setDialogSubmitting(true);
    setDialogError(null);
    try {
      await archiveProfessional(professional.id);
      closeDialog();
      setNotice(`${professional.firstName} ${professional.lastName} was archived.`);
      setRefreshKey((value) => value + 1);
    } catch (cause) {
      if (!handleSessionOrAccessError(cause)) setDialogError(displayApiError(cause, "Unable to archive professional."));
    } finally { setDialogSubmitting(false); }
  }

  async function confirmRestore(professional: Professional) {
    setDialogSubmitting(true);
    setDialogError(null);
    try {
      await restoreProfessional(professional.id);
      closeDialog();
      setNotice(`${professional.firstName} ${professional.lastName} was restored.`);
      setRefreshKey((value) => value + 1);
    } catch (cause) {
      if (!handleSessionOrAccessError(cause)) setDialogError(displayApiError(cause, "Unable to restore professional."));
    } finally { setDialogSubmitting(false); }
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
    setNotice(null);
  }

  const canWrite = role === "PERSONAL_OWNER" || role === "ORG_ADMIN" || role === "OPERATIONS";
  const canArchive = role === "PERSONAL_OWNER" || role === "ORG_ADMIN";
  const pageLoading = auth.status === "loading" || contextLoading || (auth.status === "authenticated" && !role && !contextError);

  if (auth.status === "error") {
    return <main className="grid min-h-screen place-items-center bg-[#f4f7fb] p-6"><section className="w-full max-w-md rounded-2xl bg-white p-7 shadow-sm"><h1 className="text-lg font-semibold">Sign-in check failed</h1><p role="alert" className="mt-2 text-sm text-slate-600">{auth.error}</p><button type="button" onClick={() => void auth.refresh()} className="mt-5 rounded-xl bg-[#173b70] px-4 py-2.5 text-sm font-semibold text-white">Try again</button></section></main>;
  }
  if (pageLoading) return <main className="grid min-h-screen place-items-center bg-[#f4f7fb] text-sm text-slate-600" role="status">Loading your organization...</main>;

  return (
    <AppShell organizationName={organizationName} workspaceType={workspaceType} userName={auth.user?.name ?? "Account"} role={role ?? "Member"} onSignOut={async () => { await auth.signOut(); router.replace("/login"); }}>
      <main className="mx-auto max-w-7xl">
        <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-800">Directory</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Professionals</h1><p className="mt-2 text-sm text-slate-500">Manage professionals for {organizationName}.</p></div>
          {canWrite && <button type="button" onClick={() => { setDialogError(null); setNotice(null); setDialog({ kind: "create" }); }} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#173b70] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#10264a]"><span aria-hidden="true" className="text-lg leading-none">+</span>Add professional</button>}
        </header>

        {contextError && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{contextError}<button type="button" onClick={() => window.location.reload()} className="ml-3 font-semibold underline">Retry</button></div>}
        {listError && <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"><span>{listError}</span><button type="button" onClick={() => setRefreshKey((value) => value + 1)} className="font-semibold underline">Retry</button></div>}
        {notice && <div role="status" className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"><span>{notice}</span><button type="button" aria-label="Dismiss notification" onClick={() => setNotice(null)} className="text-lg leading-none">×</button></div>}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-5 sm:px-6">
            <div><h2 className="text-base font-semibold text-slate-900">Organization directory</h2><p className="mt-1 text-sm text-slate-500">{pagination.total} {pagination.total === 1 ? "professional" : "professionals"}</p></div>
            {listLoading && <span role="status" className="inline-flex items-center gap-2 text-xs font-medium text-slate-500"><span className="h-2 w-2 animate-pulse rounded-full bg-blue-600" />Updating list</span>}
          </div>

          <form onSubmit={submitSearch} className="grid grid-cols-1 gap-3 border-b border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6 sm:p-5">
            <label className="relative block"><span className="sr-only">Search professionals</span><span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">⌕</span><input type="search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search name, email, employee ID" className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100" /></label>
            <label><span className="sr-only">Filter by status</span><select value={status} onChange={(event) => { setPage(1); setStatus(event.target.value as ProfessionalStatusFilter); }} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"><option value="ACTIVE">Active</option><option value="INACTIVE">Archived</option><option value="ALL">All statuses</option></select></label>
            <label><span className="sr-only">Filter by profession</span><select value={profession} onChange={(event) => { setPage(1); setProfession(event.target.value as Profession | ""); }} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"><option value="">All professions</option><option value="CPA">CPA</option><option value="ATTORNEY">Attorney</option><option value="OTHER">Other</option></select></label>
            <label><span className="sr-only">Sort professionals by</span><select value={sortBy} onChange={(event) => setSortBy(event.target.value as ProfessionalSortField)} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"><option value="createdAt">Date added</option><option value="firstName">First name</option><option value="lastName">Last name</option><option value="status">Status</option></select></label>
            <label><span className="sr-only">Sort direction</span><select value={sortOrder} onChange={(event) => setSortOrder(event.target.value as "asc" | "desc")} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"><option value="desc">Newest first</option><option value="asc">Oldest first</option></select></label>
            <button type="submit" className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100">Search</button>
          </form>

          {listLoading && professionals.length === 0 ? (
            <div role="status" className="space-y-3 p-5 sm:p-6"><div className="h-10 animate-pulse rounded-lg bg-slate-100" /><div className="h-14 animate-pulse rounded-lg bg-slate-100" /><div className="h-14 animate-pulse rounded-lg bg-slate-100" /><p className="text-center text-sm text-slate-500">Loading professionals...</p></div>
          ) : !listLoading && listError && professionals.length === 0 ? (
            <div className="px-5 py-14 text-center sm:px-6"><h3 className="text-sm font-semibold text-slate-900">Professionals could not be loaded</h3><p className="mt-2 text-sm text-slate-500">Use the retry action above to request the directory again.</p></div>
          ) : !listLoading && professionals.length === 0 ? (
            <div className="px-5 py-16 text-center sm:px-6"><div aria-hidden="true" className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-xl text-blue-800">♙</div><h3 className="mt-4 text-base font-semibold text-slate-900">{search || status !== "ACTIVE" || profession ? "No matching professionals" : "No professionals yet"}</h3><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">{search || status !== "ACTIVE" || profession ? "Try another name, email, employee ID, or status filter." : "Add the first professional to begin building your organization directory."}</p>{canWrite && !search && status === "ACTIVE" && <button type="button" onClick={() => setDialog({ kind: "create" })} className="mt-5 rounded-xl bg-[#173b70] px-4 py-2.5 text-sm font-semibold text-white">Add professional</button>}</div>
          ) : (
            <>
              <div className="space-y-3 p-4 md:hidden">
                {professionals.map((professional) => <article key={professional.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-start justify-between gap-3"><div className="min-w-0"><button type="button" onClick={() => void openDetails(professional)} className="truncate text-left font-semibold text-slate-900 hover:text-blue-800">{professional.firstName} {professional.lastName}</button><p className="mt-1 truncate text-sm text-slate-500">{professional.email || professional.phone || "No contact details"}</p></div><ProfessionalStatusBadge status={professional.status} /></div>
                  <dl className="mt-4 grid grid-cols-2 gap-3 text-sm"><div><dt className="text-xs text-slate-500">Employee ID</dt><dd className="mt-1 font-medium">{professional.employeeId || "-"}</dd></div><div><dt className="text-xs text-slate-500">Profession</dt><dd className="mt-1 font-medium">{professional.profession === "ATTORNEY" ? "Attorney" : professional.profession || "-"}</dd></div><div><dt className="text-xs text-slate-500">Title</dt><dd className="mt-1 truncate font-medium">{professional.jobTitle || "-"}</dd></div></dl>
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3"><button type="button" onClick={() => void openDetails(professional)} className="rounded-lg px-2 py-2 text-xs font-semibold text-blue-800">Details</button>{canWrite && <button type="button" onClick={() => { setDialogError(null); setDialog({ kind: "edit", professional }); }} className="rounded-lg px-2 py-2 text-xs font-semibold text-slate-700">Edit</button>}{canArchive && professional.status === "ACTIVE" && <button type="button" onClick={() => { setDialogError(null); setDialog({ kind: "archive", professional }); }} className="rounded-lg px-2 py-2 text-xs font-semibold text-red-700">Archive</button>}{canArchive && professional.status === "INACTIVE" && <button type="button" onClick={() => { setDialogError(null); setDialog({ kind: "restore", professional }); }} className="rounded-lg px-2 py-2 text-xs font-semibold text-emerald-800">Restore</button>}</div>
                </article>)}
              </div>

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                  <thead><tr className="bg-white text-[11px] uppercase tracking-[0.12em] text-slate-500"><th scope="col" className="px-6 py-3 font-semibold">Professional</th><th scope="col" className="px-4 py-3 font-semibold">Employee ID</th><th scope="col" className="px-4 py-3 font-semibold">Profession</th><th scope="col" className="px-4 py-3 font-semibold">Title / department</th><th scope="col" className="px-4 py-3 font-semibold">Status</th><th scope="col" className="px-6 py-3 text-right font-semibold">Actions</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">{professionals.map((professional) => <tr key={professional.id} className="transition hover:bg-slate-50/80">
                    <td className="px-6 py-4"><div className="flex items-center gap-3"><div aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-xs font-bold text-[#173b70]">{`${professional.firstName[0] ?? ""}${professional.lastName[0] ?? ""}`.toUpperCase()}</div><div className="min-w-0"><button type="button" onClick={() => void openDetails(professional)} className="block max-w-xs truncate text-left font-semibold text-slate-900 hover:text-blue-800">{professional.firstName} {professional.lastName}</button><p className="mt-1 max-w-xs truncate text-xs text-slate-500">{professional.email || professional.phone || "No contact details"}</p></div></div></td>
                    <td className="px-4 py-4 text-slate-600">{professional.employeeId || "-"}</td><td className="px-4 py-4 text-slate-600">{professional.profession === "ATTORNEY" ? "Attorney" : professional.profession || "-"}</td><td className="px-4 py-4 text-slate-600">{professional.jobTitle || "—"}{professional.department && <span className="mt-1 block text-xs text-slate-400">{professional.department}</span>}</td><td className="px-4 py-4"><ProfessionalStatusBadge status={professional.status} /></td>
                    <td className="px-6 py-4"><div className="flex justify-end gap-1"><button type="button" onClick={() => void openDetails(professional)} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-50">Details</button>{canWrite && <button type="button" onClick={() => { setDialogError(null); setDialog({ kind: "edit", professional }); }} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">Edit</button>}{canArchive && professional.status === "ACTIVE" && <button type="button" onClick={() => { setDialogError(null); setDialog({ kind: "archive", professional }); }} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50">Archive</button>}{canArchive && professional.status === "INACTIVE" && <button type="button" onClick={() => { setDialogError(null); setDialog({ kind: "restore", professional }); }} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50">Restore</button>}</div></td>
                  </tr>)}</tbody>
                </table>
              </div>

              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-4 sm:px-6">
                <p className="text-xs text-slate-500">Showing {pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}–{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}</p>
                <div className="flex items-center gap-2"><button type="button" disabled={page <= 1 || listLoading} onClick={() => setPage((value) => value - 1)} className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40">Previous</button><span className="min-w-16 text-center text-xs text-slate-500">Page {pagination.totalPages === 0 ? 0 : page} of {pagination.totalPages}</span><button type="button" disabled={page >= pagination.totalPages || listLoading} onClick={() => setPage((value) => value + 1)} className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40">Next</button></div>
              </footer>
            </>
          )}
        </section>
      </main>

      {dialog?.kind === "create" && <Dialog title="Add professional" onClose={closeDialog} size="large"><p className="-mt-3 mb-5 text-sm text-slate-500">Add a person to {organizationName}.</p><ProfessionalForm submitting={dialogSubmitting} error={dialogError} onCancel={closeDialog} onSave={saveProfessional} /></Dialog>}
      {dialog?.kind === "edit" && <Dialog title="Edit professional" onClose={closeDialog} size="large"><p className="-mt-3 mb-5 text-sm text-slate-500">Update {dialog.professional.firstName} {dialog.professional.lastName}.</p><ProfessionalForm key={dialog.professional.id} professional={dialog.professional} submitting={dialogSubmitting} error={dialogError} onCancel={closeDialog} onSave={saveProfessional} /></Dialog>}
      {dialog?.kind === "details" && <Dialog title="Professional details" onClose={closeDialog} size="large">{dialogLoading ? <p role="status" className="py-10 text-center text-sm text-slate-500">Loading professional details...</p> : dialogError ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{dialogError}</div> : detailProfessional ? <ProfessionalDetails professional={detailProfessional} canEdit={canWrite} onEdit={() => { setDialogError(null); setDialog({ kind: "edit", professional: detailProfessional }); }} /> : <p className="py-8 text-sm text-slate-500">No professional details available.</p>}</Dialog>}
      {dialog?.kind === "archive" && <Dialog title="Archive professional" onClose={closeDialog}><p className="text-sm leading-6 text-slate-600">Archive <span className="font-semibold text-slate-900">{dialog.professional.firstName} {dialog.professional.lastName}</span>? They will be marked inactive and hidden from the default active list. You can still find them using the Archived status filter.</p>{dialogError && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{dialogError}</p>}<div className="mt-6 flex justify-end gap-3"><button type="button" disabled={dialogSubmitting} onClick={closeDialog} className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 disabled:opacity-50">Cancel</button><button type="button" disabled={dialogSubmitting} onClick={() => void confirmArchive(dialog.professional)} className="min-h-10 rounded-xl bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50">{dialogSubmitting ? "Archiving..." : "Archive professional"}</button></div></Dialog>}
      {dialog?.kind === "restore" && <Dialog title="Restore professional" onClose={closeDialog}><p className="text-sm leading-6 text-slate-600">Restore <span className="font-semibold text-slate-900">{dialog.professional.firstName} {dialog.professional.lastName}</span> to the active directory?</p>{dialogError && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{dialogError}</p>}<div className="mt-6 flex justify-end gap-3"><button type="button" disabled={dialogSubmitting} onClick={closeDialog} className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 disabled:opacity-50">Cancel</button><button type="button" disabled={dialogSubmitting} onClick={() => void confirmRestore(dialog.professional)} className="min-h-10 rounded-xl bg-[#173b70] px-4 text-sm font-semibold text-white disabled:opacity-50">{dialogSubmitting ? "Restoring..." : "Restore professional"}</button></div></Dialog>}
    </AppShell>
  );
}
