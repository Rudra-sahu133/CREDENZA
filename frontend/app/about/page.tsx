"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AboutShowcase } from "@/components/about/about-showcase";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/hooks/use-auth";
import { fetchCurrentWorkspace } from "@/services/workspaces";
import type { WorkspaceContext } from "@/types/workspace";

export default function AboutPage() {
  const auth = useAuth();
  const router = useRouter();
  const [context, setContext] = useState<WorkspaceContext | null>(null);

  const loadWorkspace = useCallback(async () => {
    try {
      const current = await fetchCurrentWorkspace();
      setContext(current);
    } catch {
      // Keep About Us accessible even if workspace context has not been selected yet.
    }
  }, []);

  useEffect(() => {
    if (auth.status === "authenticated") {
      void Promise.resolve().then(loadWorkspace);
    }
  }, [auth.status, loadWorkspace]);

  if (auth.status === "authenticated") {
    return (
      <AppShell
        organizationName={context?.workspace.name ?? "Personal Workspace"}
        userName={auth.user?.name ?? "Account"}
        role={context?.contextRole ?? "Member"}
        workspaceType={context?.workspace.type ?? null}
        isSuperAdmin={Boolean(auth.user?.isSuperAdmin)}
        onWorkspaceChanged={(next) => setContext(next)}
        onSignOut={async () => {
          await auth.signOut();
          router.replace("/login");
        }}
      >
        <main className="mx-auto max-w-7xl">
          <AboutShowcase isAuthenticated />
        </main>
      </AppShell>
    );
  }

  return (
    <div className="min-h-screen bg-[#040914] px-4 py-6 text-white sm:px-6 lg:px-10 lg:py-8">
      <header className="mx-auto mb-6 flex max-w-7xl items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-3.5 backdrop-blur-md">
        <Link href="/" className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-sky-400 to-blue-600 text-sm font-bold text-white"
          >
            C
          </span>
          <span className="text-xs font-bold tracking-[0.24em] text-white sm:text-sm">CREDENZA</span>
        </Link>
        <nav aria-label="Public navigation" className="flex items-center gap-4 text-sm">
          <Link href="/about" aria-current="page" className="font-medium text-sky-300">
            About Us
          </Link>
          <Link
            href="/login"
            className="rounded-xl bg-blue-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-400 sm:text-sm"
          >
            Sign in
          </Link>
        </nav>
      </header>
      <main className="mx-auto max-w-7xl">
        <AboutShowcase isAuthenticated={false} />
      </main>
    </div>
  );
}
