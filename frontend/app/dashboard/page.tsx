"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/hooks/use-auth";
import { fetchCurrentOrganization, OrganizationApiError } from "@/services/organizations";
import type { CurrentOrganization } from "@/types/organization";

export default function DashboardPage() {
  const auth = useAuth();
  const router = useRouter();
  const [current, setCurrent] = useState<CurrentOrganization | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCurrentOrganization = useCallback(async () => {
    setError(null);
    try {
      const result = await fetchCurrentOrganization();
      if (!result.organization || !result.membership) {
        router.replace("/onboarding");
        return;
      }
      setCurrent(result);
    } catch (cause) {
      if (cause instanceof OrganizationApiError && ["ACTIVE_ORGANIZATION_REQUIRED", "ORGANIZATION_ACCESS_DENIED", "ORGANIZATION_MEMBERSHIP_INACTIVE"].includes(cause.code ?? "")) {
        router.replace("/organizations/select");
      } else if (cause instanceof OrganizationApiError && cause.status === 401) {
        router.replace("/login");
      } else {
        setError(cause instanceof Error ? cause.message : "Unable to load your organization.");
      }
    }
  }, [router]);

  useEffect(() => {
    if (auth.status === "unauthenticated") router.replace("/login");
    else if (auth.status === "authenticated") void Promise.resolve().then(loadCurrentOrganization);
  }, [auth.status, loadCurrentOrganization, router]);

  const loading = auth.status === "loading" || (auth.status === "authenticated" && !current && !error);

  return (
    <AppShell organizationName={current?.organization?.name ?? "Your organization"} userName={auth.user?.name ?? "Account"} role={current?.membership?.role ?? "Member"} onSignOut={async () => { await auth.signOut(); router.replace("/login"); }}>
    <main className="min-h-screen text-slate-900">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between rounded-2xl border border-white bg-white px-6 py-4 shadow-sm">
          <Link href="/" className="text-sm font-bold tracking-[0.22em] text-[#173b70]">CREDENZA</Link>
          {auth.user && <span className="text-sm text-slate-600">{auth.user.name}</span>}
        </header>

        {loading && <p role="status" className="mt-8 rounded-2xl border border-white bg-white p-6 text-sm text-slate-600 shadow-sm">Checking your organization access…</p>}
        {auth.status === "error" && <div role="alert" className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900"><p>{auth.error}</p><button onClick={() => void auth.refresh()} className="mt-3 font-semibold underline">Try again</button></div>}
        {error && <div role="alert" className="mt-8 rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800"><p>{error}</p><button onClick={() => void loadCurrentOrganization()} className="mt-3 font-semibold underline">Try again</button></div>}

        {current?.organization && current.membership && (
          <>
            <section className="mt-8 rounded-3xl bg-[#10264a] p-8 text-white shadow-sm sm:p-12">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-200">{current.organization.name}</p>
              <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">Welcome, {auth.user?.name ?? "to your workspace"}</h1>
              <p className="mt-4 max-w-2xl text-sm leading-6 text-blue-100/85">Your CREDENZA workspace is ready. Organization credential and compliance tools will appear here as they become available.</p>
              <span className="mt-7 inline-flex rounded-full bg-white/10 px-4 py-2 text-sm font-semibold">{current.membership.role}</span>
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
