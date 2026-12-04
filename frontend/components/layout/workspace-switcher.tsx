"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ensurePersonalWorkspace,
  fetchCurrentWorkspace,
  fetchWorkspaces,
  isStaleWorkspaceError,
  switchActiveWorkspace,
  WorkspaceApiError,
} from "@/services/workspaces";
import type { WorkspaceContext, WorkspaceListItem } from "@/types/workspace";

type Props = {
  fallbackName: string;
  refreshKey?: number;
  onWorkspaceChanged?: (context: WorkspaceContext) => void;
};

function availabilityLabel(item: WorkspaceListItem): string | null {
  if (item.availability === "PROVISIONING_DISABLED") return "Provisioning disabled";
  if (item.availability === "INACTIVE") return "Inactive";
  if (item.availability === "CONFLICT") return "Unavailable";
  if (item.availability === "PROVISIONING") return "Provisioning";
  return null;
}

export function WorkspaceSwitcher({ fallbackName, refreshKey = 0, onWorkspaceChanged }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [current, setCurrent] = useState<WorkspaceContext | null>(null);
  const [items, setItems] = useState<WorkspaceListItem[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);

  const loadWorkspaces = useCallback(async () => {
    setLoading(true);
    setError(null);
    setStale(false);
    try {
      const [listResult, currentResult] = await Promise.all([
        fetchWorkspaces(),
        fetchCurrentWorkspace().catch((cause: unknown) => {
          if (isStaleWorkspaceError(cause)) {
            setStale(true);
            setError(cause.message);
            return null;
          }
          throw cause;
        }),
      ]);
      setItems(listResult.workspaces);
      setCurrent(currentResult);
    } catch (cause) {
      if (cause instanceof WorkspaceApiError && cause.status === 401) {
        router.replace("/login");
        return;
      }
      setStale(isStaleWorkspaceError(cause));
      setError(cause instanceof Error ? cause.message : "Unable to load workspaces.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void Promise.resolve().then(loadWorkspaces);
  }, [loadWorkspaces, refreshKey]);

  async function handleSelect(item: WorkspaceListItem) {
    const key = item.workspaceId ?? item.targetWorkspaceId ?? item.type;
    setSwitchingId(key);
    setError(null);
    setStale(false);
    try {
      let nextContext: WorkspaceContext;
      if (item.type === "PERSONAL") {
        nextContext = item.workspaceId
          ? await switchActiveWorkspace(item.workspaceId)
          : await ensurePersonalWorkspace();
      } else if (item.targetWorkspaceId) {
        nextContext = await switchActiveWorkspace(item.targetWorkspaceId);
      } else {
        throw new Error("Workspace target ID is missing.");
      }

      setCurrent(nextContext);
      setOpen(false);
      onWorkspaceChanged?.(nextContext);
      await loadWorkspaces();

      if (nextContext.workspace.type === "PERSONAL" && (pathname === "/team" || pathname === "/organizations/select")) {
        router.replace("/dashboard");
      } else if (pathname === "/dashboard") {
        router.refresh();
      } else {
        window.location.assign(pathname);
      }
    } catch (cause) {
      if (cause instanceof WorkspaceApiError && cause.status === 401) {
        router.replace("/login");
        return;
      }
      setStale(isStaleWorkspaceError(cause));
      setError(cause instanceof Error ? cause.message : "Unable to switch workspace.");
    } finally {
      setSwitchingId(null);
    }
  }

  const activeName = current?.workspace.name ?? fallbackName;
  const activeTypeLabel = current?.workspace.type === "PERSONAL" ? "Personal" : "Organization";
  const hasOrganizations = items.some((item) => item.type === "ORGANIZATION");

  return (
    <div className="mt-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/8 px-3 py-2 text-left text-xs text-white transition hover:bg-white/12"
      >
        <span className="min-w-0">
          <span className="block truncate font-semibold" title={activeName}>{activeName}</span>
          <span className="mt-0.5 block text-[11px] text-blue-200">{loading ? "Checking workspace…" : activeTypeLabel}</span>
        </span>
        <span aria-hidden="true" className="shrink-0 text-[10px] text-blue-200">{open ? "▲" : "▼"}</span>
      </button>

      {error && (
        <div role="alert" className="mt-2 rounded-xl border border-amber-300/40 bg-amber-950/50 px-3 py-2 text-[11px] text-amber-100">
          <p>{stale ? "Workspace context needs attention: " : ""}{error}</p>
          <button type="button" onClick={() => void loadWorkspaces()} className="mt-1 font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {open && (
        <div className="mt-2 space-y-1.5 rounded-xl border border-white/15 bg-[#0b1b36] p-2">
          {loading && <p className="px-2 py-1 text-[11px] text-blue-200">Loading workspaces…</p>}
          {!loading && items.length === 0 && (
            <p className="px-2 py-1 text-[11px] text-blue-200">No workspaces available.</p>
          )}
          {!loading && items.map((item) => {
            const key = item.workspaceId ?? item.targetWorkspaceId ?? item.type;
            const disabledReason = availabilityLabel(item);
            const canSelect = (item.availability === "AVAILABLE" || item.availability === "PROVISIONABLE") && !item.isCurrent;
            return (
              <button
                key={key}
                type="button"
                disabled={!canSelect || switchingId !== null}
                onClick={() => void handleSelect(item)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                  item.isCurrent
                    ? "bg-white/15 font-semibold text-white"
                    : canSelect
                      ? "text-slate-200 hover:bg-white/10 hover:text-white"
                      : "cursor-not-allowed text-slate-400 opacity-70"
                }`}
              >
                <span className="min-w-0">
                  <span className="block truncate">{item.displayName}</span>
                  <span className="block text-[10px] text-blue-200/80">
                    {item.type === "PERSONAL" ? "Personal" : (item.contextRole ?? "Organization")}
                    {disabledReason ? ` · ${disabledReason}` : ""}
                  </span>
                </span>
                {item.isCurrent && <span className="shrink-0 text-[10px] text-blue-200">Active</span>}
                {switchingId === key && <span className="shrink-0 text-[10px] text-blue-200">Switching…</span>}
              </button>
            );
          })}
          {!loading && !hasOrganizations && (
            <Link href="/onboarding" className="block rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-blue-200 hover:bg-white/10 hover:text-white">
              + Create an organization
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
