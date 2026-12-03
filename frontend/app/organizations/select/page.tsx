"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import { fetchOrganizationChoices, OrganizationApiError, selectActiveOrganization } from "@/services/organizations";
import type { OrganizationChoice } from "@/types/organization";

export default function OrganizationSelectionPage() {
  const auth = useAuth();
  const router = useRouter();
  const [choices, setChoices] = useState<OrganizationChoice[]>([]);
  const [hasMembership, setHasMembership] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selecting, setSelecting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadChoices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const available = await fetchOrganizationChoices();
      setHasMembership(available.hasMembership);
      if (available.choices.length === 0 && !available.hasMembership) {
        router.replace("/onboarding");
      } else if (available.choices.length === 1) {
        await selectActiveOrganization(available.choices[0].organization.id);
        router.replace("/dashboard");
      } else {
        setChoices(available.choices);
      }
    } catch (cause) {
      if (cause instanceof OrganizationApiError && cause.status === 401) {
        router.replace("/login");
      } else {
        setError(cause instanceof Error ? cause.message : "Unable to load your organization memberships.");
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (auth.status === "unauthenticated") router.replace("/login");
    else if (auth.status === "authenticated") void Promise.resolve().then(loadChoices);
  }, [auth.status, loadChoices, router]);

  async function chooseOrganization(organizationId: string) {
    setSelecting(organizationId);
    setError(null);
    try {
      await selectActiveOrganization(organizationId);
      router.replace("/dashboard");
    } catch (cause) {
      if (cause instanceof OrganizationApiError && cause.status === 401) router.replace("/login");
      else setError(cause instanceof Error ? cause.message : "Unable to select this organization.");
    } finally {
      setSelecting(null);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f4f7fb] px-5 py-10 text-slate-900">
      <section className="w-full max-w-2xl rounded-[2rem] border border-white bg-white p-8 shadow-[0_28px_90px_-40px_rgba(15,35,70,0.28)] sm:p-12">
        <Link href="/" className="text-xs font-semibold tracking-[0.22em] text-blue-800">CREDENZA</Link>
        <h1 className="mt-8 text-3xl font-semibold tracking-tight">Choose an organization</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Your account belongs to more than one organization. Choose which organization to open for this session.</p>

        {(auth.status === "loading" || (loading && auth.status !== "error")) && <p role="status" className="mt-7 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Loading your organization memberships…</p>}
        {auth.status === "error" && <p role="alert" className="mt-7 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{auth.error}</p>}
        {error && <div role="alert" className="mt-7 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><p>{error}</p><button onClick={() => void loadChoices()} className="mt-3 font-semibold underline">Try again</button></div>}

        {!loading && !error && choices.length === 0 && hasMembership && <p role="alert" className="mt-7 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">You have an organization membership, but none is currently active. Ask an Organization Admin to restore your access. You cannot create another organization while this membership exists.</p>}
        {!loading && !error && choices.length > 1 && (
          <ul className="mt-7 space-y-3">
            {choices.map(({ organization, membership }) => (
              <li key={organization.id}>
                <button
                  type="button"
                  onClick={() => void chooseOrganization(organization.id)}
                  disabled={selecting !== null}
                  className="flex w-full items-center justify-between gap-4 rounded-xl border border-slate-200 p-4 text-left transition hover:border-blue-400 hover:bg-blue-50 disabled:cursor-wait disabled:opacity-60"
                >
                  <span><span className="block font-semibold">{organization.name}</span><span className="mt-1 block text-sm text-slate-500">{organization.slug}</span></span>
                  <span className="shrink-0 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">{membership.role}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-8 text-xs text-slate-500">Your selection is stored in your server-side session and can be changed by returning here.</p>
      </section>
    </main>
  );
}
