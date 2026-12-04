"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import {
  ensurePersonalWorkspace,
  fetchWorkspaces,
  switchActiveWorkspace,
  WorkspaceApiError,
} from "@/services/workspaces";
import type { WorkspaceListItem } from "@/types/workspace";

export default function OrganizationSelectionPage() {
  const auth = useAuth();
  const router = useRouter();
  const [workspaces, setWorkspaces] = useState<WorkspaceListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selecting, setSelecting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadWorkspaces = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const available = await fetchWorkspaces();
      setWorkspaces(available.workspaces);
    } catch (cause) {
      if (cause instanceof WorkspaceApiError && cause.status === 401) {
        router.replace("/login");
      } else {
        setError(cause instanceof Error ? cause.message : "Unable to load your available workspaces.");
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (auth.status === "unauthenticated") router.replace("/login");
    else if (auth.status === "authenticated") void Promise.resolve().then(loadWorkspaces);
  }, [auth.status, loadWorkspaces, router]);

  async function chooseWorkspace(item: WorkspaceListItem) {
    const key = item.workspaceId ?? item.targetWorkspaceId ?? item.type;
    setSelecting(key);
    setError(null);
    try {
      if (item.type === "PERSONAL") {
        if (item.workspaceId) await switchActiveWorkspace(item.workspaceId);
        else await ensurePersonalWorkspace();
      } else if (item.targetWorkspaceId) {
        await switchActiveWorkspace(item.targetWorkspaceId);
      } else {
        throw new Error("Workspace target ID is missing.");
      }
      router.replace("/dashboard");
    } catch (cause) {
      if (cause instanceof WorkspaceApiError && cause.status === 401) router.replace("/login");
      else setError(cause instanceof Error ? cause.message : "Unable to select this workspace.");
    } finally {
      setSelecting(null);
    }
  }

  const selectable = workspaces.filter((item) => item.availability === "AVAILABLE" || item.availability === "PROVISIONABLE");

  return (
    <main className="grid min-h-screen place-items-center bg-[#f4f7fb] px-5 py-10 text-slate-900">
      <section className="w-full max-w-2xl rounded-[2rem] border border-white bg-white p-8 shadow-[0_28px_90px_-40px_rgba(15,35,70,0.28)] sm:p-12">
        <Link href="/" className="text-xs font-semibold tracking-[0.22em] text-blue-800">CREDENZA</Link>
        <h1 className="mt-8 text-3xl font-semibold tracking-tight">Choose a workspace</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Select which Personal or Organization Workspace to open for this session.</p>

        {(auth.status === "loading" || (loading && auth.status !== "error")) && <p role="status" className="mt-7 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Loading your workspaces…</p>}
        {auth.status === "error" && <p role="alert" className="mt-7 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{auth.error}</p>}
        {error && <div role="alert" className="mt-7 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><p>{error}</p><button onClick={() => void loadWorkspaces()} className="mt-3 font-semibold underline">Try again</button></div>}

        {!loading && !error && selectable.length === 0 && (
          <p role="alert" className="mt-7 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
            No selectable workspaces are currently available. You can{" "}
            <Link href="/onboarding" className="font-semibold underline">create an organization</Link> or contact an administrator.
          </p>
        )}

        {!loading && !error && workspaces.length > 0 && (
          <ul className="mt-7 space-y-3">
            {workspaces.map((item) => {
              const key = item.workspaceId ?? item.targetWorkspaceId ?? item.type;
              const canSelect = item.availability === "AVAILABLE" || item.availability === "PROVISIONABLE";
              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => void chooseWorkspace(item)}
                    disabled={!canSelect || selecting !== null}
                    className="flex w-full items-center justify-between gap-4 rounded-xl border border-slate-200 p-4 text-left transition hover:border-blue-400 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span>
                      <span className="block font-semibold">{item.displayName}</span>
                      <span className="mt-1 block text-sm text-slate-500">
                        {item.type === "PERSONAL" ? "Personal Workspace" : "Organization Workspace"}
                        {item.availability === "PROVISIONING_DISABLED" ? " · Provisioning disabled" : ""}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">
                      {item.contextRole ?? item.status}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-8 text-xs text-slate-500">Your selection is stored in your server-side session and can be changed from the workspace switcher.</p>
      </section>
    </main>
  );
}
