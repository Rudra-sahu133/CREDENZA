"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { InvitationInbox } from "@/components/invitations/invitation-inbox";
import { useAuth } from "@/hooks/use-auth";
import {
  fetchCurrentWorkspace,
  fetchWorkspaces,
  isStaleWorkspaceError,
  switchActiveWorkspace,
  WorkspaceApiError,
} from "@/services/workspaces";
import type { WorkspaceContext, WorkspaceListItem } from "@/types/workspace";

export default function DashboardPage() {
  const auth = useAuth();
  const router = useRouter();
  const [context, setContext] = useState<WorkspaceContext | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceListItem[]>([]);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [workspaceRefreshKey, setWorkspaceRefreshKey] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const loadCurrentWorkspace = useCallback(async () => {
    setError(null);
    try {
      const [currentContext, listResult] = await Promise.all([
        fetchCurrentWorkspace(),
        fetchWorkspaces(),
      ]);
      setContext(currentContext);
      setWorkspaces(listResult.workspaces);
    } catch (cause) {
      if (cause instanceof WorkspaceApiError && cause.status === 401) {
        router.replace("/login");
      } else if (isStaleWorkspaceError(cause)) {
        router.replace("/organizations/select");
      } else {
        setError(cause instanceof Error ? cause.message : "Unable to load your workspace.");
      }
    }
  }, [router]);

  useEffect(() => {
    if (auth.status === "unauthenticated") router.replace("/login");
    else if (auth.status === "authenticated") void Promise.resolve().then(loadCurrentWorkspace);
  }, [auth.status, loadCurrentWorkspace, router]);

  async function handleSwitchToOrg(workspaceId: string) {
    setSwitchingId(workspaceId);
    setError(null);
    try {
      const nextContext = await switchActiveWorkspace(workspaceId);
      setContext(nextContext);
      await loadCurrentWorkspace();
    } catch (cause) {
      if (cause instanceof WorkspaceApiError && cause.status === 401) {
        router.replace("/login");
      } else {
        setError(cause instanceof Error ? cause.message : "Unable to switch workspace.");
      }
    } finally {
      setSwitchingId(null);
    }
  }

  const loading = auth.status === "loading" || (auth.status === "authenticated" && !context && !error);
  const orgWorkspaces = workspaces.filter((item) => item.type === "ORGANIZATION");
  const isPersonal = context?.workspace.type === "PERSONAL";

  return (
    <AppShell
      organizationName={context?.workspace.name ?? "Personal Workspace"}
      userName={auth.user?.name ?? "Account"}
      role={context?.contextRole ?? "Member"}
      workspaceType={context?.workspace.type ?? null}
      workspaceRefreshKey={workspaceRefreshKey}
      isSuperAdmin={Boolean(auth.user?.isSuperAdmin)}
      onWorkspaceChanged={(next) => {
        setContext(next);
        void loadCurrentWorkspace();
      }}
      onSignOut={async () => { await auth.signOut(); router.replace("/login"); }}
    >
      <main className="min-h-screen text-slate-900">
        <div className="mx-auto max-w-5xl">
          <header className="flex items-center justify-between rounded-2xl border border-white bg-white px-6 py-4 shadow-sm">
            <Link href="/" className="text-sm font-bold tracking-[0.22em] text-[#173b70]">CREDENZA</Link>
            {auth.user && <span className="text-sm text-slate-600">{auth.user.name}</span>}
          </header>

          {loading && <p role="status" className="mt-8 rounded-2xl border border-white bg-white p-6 text-sm text-slate-600 shadow-sm">Checking your workspace access…</p>}
          {auth.status === "error" && <div role="alert" className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900"><p>{auth.error}</p><button onClick={() => void auth.refresh()} className="mt-3 font-semibold underline">Try again</button></div>}
          {error && <div role="alert" className="mt-8 rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800"><p>{error}</p><button onClick={() => void loadCurrentWorkspace()} className="mt-3 font-semibold underline">Try again</button></div>}

          {context && isPersonal && (
            <>
              <section className="mt-8 rounded-3xl bg-[#10264a] p-8 text-white shadow-sm sm:p-12">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-200">Personal Workspace</p>
                <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">Welcome, {auth.user?.name ?? "to your workspace"}</h1>
                <p className="mt-4 max-w-2xl text-sm leading-6 text-blue-100/85">You are signed in to your Personal Workspace. Switch to an Organization Workspace to manage professionals, licenses, certificates, courses, and team members.</p>
                <span className="mt-7 inline-flex rounded-full bg-white/10 px-4 py-2 text-sm font-semibold">{context.contextRole}</span>
              </section>
              <InvitationInbox
                onAccepted={() => {
                  setWorkspaceRefreshKey((n) => n + 1);
                  void loadCurrentWorkspace();
                }}
              />
              <section className="mt-6 rounded-2xl border border-white bg-white p-6 shadow-sm">
                <h2 className="text-lg font-semibold">Organization Workspaces</h2>
                {orgWorkspaces.length === 0 ? (
                  <div className="mt-3">
                    <p className="text-sm leading-6 text-slate-600">You do not belong to an active organization yet. Create an organization to begin managing team credentials.</p>
                    <Link href="/onboarding" className="mt-5 inline-flex rounded-xl bg-[#173b70] px-4 py-3 text-sm font-semibold text-white hover:bg-[#10264a]">Create organization</Link>
                  </div>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {orgWorkspaces.map((item) => {
                      const canSwitch = item.targetWorkspaceId && (item.availability === "AVAILABLE" || item.availability === "PROVISIONABLE");
                      return (
                        <li key={item.targetWorkspaceId ?? item.displayName} className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-4">
                          <div>
                            <p className="font-semibold text-slate-900">{item.displayName}</p>
                            <p className="mt-0.5 text-xs text-slate-500">{item.contextRole ?? "Member"} · {item.availability === "PROVISIONING_DISABLED" ? "Provisioning disabled" : "Organization Workspace"}</p>
                          </div>
                          <button
                            type="button"
                            disabled={!canSwitch || switchingId !== null}
                            onClick={() => item.targetWorkspaceId && void handleSwitchToOrg(item.targetWorkspaceId)}
                            className="rounded-xl bg-[#173b70] px-4 py-2 text-sm font-semibold text-white hover:bg-[#10264a] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {switchingId === item.targetWorkspaceId ? "Switching…" : "Open"}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </>
          )}

          {context && !isPersonal && context.organization && context.membership && (
            <>
              <section className="mt-8 rounded-3xl bg-[#10264a] p-8 text-white shadow-sm sm:p-12">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-200">{context.organization.name}</p>
                <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">Welcome, {auth.user?.name ?? "to your workspace"}</h1>
                <p className="mt-4 max-w-2xl text-sm leading-6 text-blue-100/85">Your CREDENZA workspace is ready. Organization credential and compliance tools will appear here as they become available.</p>
                <span className="mt-7 inline-flex rounded-full bg-white/10 px-4 py-2 text-sm font-semibold">{context.membership.role}</span>
              </section>
              <section className="mt-6 rounded-2xl border border-white bg-white p-6 shadow-sm">
                <h2 className="text-lg font-semibold">Getting started</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">This dashboard is a starting point. Manage your organization team from the team page.</p>
                <Link href="/team" className="mt-5 inline-flex rounded-xl bg-[#173b70] px-4 py-3 text-sm font-semibold text-white hover:bg-[#10264a]">Open team</Link>
              </section>
            </>
          )}
        </div>
      </main>
    </AppShell>
  );
}
