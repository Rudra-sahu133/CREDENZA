"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/hooks/use-auth";
import { createOrganization, fetchCurrentOrganization, OrganizationApiError } from "@/services/organizations";
import { switchActiveWorkspace } from "@/services/workspaces";
import type { CurrentOrganization } from "@/types/organization";

type OnboardingState = "checking" | "create" | "complete" | "error";

export default function OrganizationOnboardingPage() {
  const router = useRouter();
  const auth = useAuth();
  const [state, setState] = useState<OnboardingState>("checking");
  const [current, setCurrent] = useState<CurrentOrganization | null>(null);
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  const setCurrentState = useCallback((result: CurrentOrganization) => {
    setCurrent(result);
    setState(result.organization && result.membership ? "complete" : "create");
  }, []);

  useEffect(() => {
    if (auth.status !== "authenticated") return;
    let active = true;
    fetchCurrentOrganization().then((result) => {
      if (!active) return;
      if (result.organization && result.membership) router.replace("/dashboard");
      else setCurrentState(result);
    }).catch((cause: unknown) => {
      if (!active) return;
      if (cause instanceof OrganizationApiError && ["ACTIVE_ORGANIZATION_REQUIRED", "ORGANIZATION_ACCESS_DENIED", "ORGANIZATION_MEMBERSHIP_INACTIVE"].includes(cause.code ?? "")) {
        router.replace("/organizations/select");
        return;
      }
      if (cause instanceof OrganizationApiError && cause.status === 401) {
        router.replace("/login");
        return;
      }
      setRequestError(cause instanceof Error ? cause.message : "Unable to load your organization.");
      setState("error");
    });
    return () => { active = false; };
  }, [auth.status, router, setCurrentState]);

  async function reloadCurrentOrganization() {
    setState("checking");
    setRequestError(null);
    try {
      const result = await fetchCurrentOrganization();
      if (result.organization && result.membership) router.replace("/dashboard");
      else setCurrentState(result);
    } catch (cause) {
      if (cause instanceof OrganizationApiError && ["ACTIVE_ORGANIZATION_REQUIRED", "ORGANIZATION_ACCESS_DENIED", "ORGANIZATION_MEMBERSHIP_INACTIVE"].includes(cause.code ?? "")) {
        router.replace("/organizations/select");
        return;
      }
      if (cause instanceof OrganizationApiError && cause.status === 401) {
        router.replace("/login");
        return;
      }
      setRequestError(cause instanceof Error ? cause.message : "Unable to load your organization.");
      setState("error");
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError(null);
    try {
      await auth.signOut();
    } catch (cause) {
      setSignOutError(cause instanceof Error ? cause.message : "Unable to sign out. Please retry.");
    } finally {
      setSigningOut(false);
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNameError(null);
    setRequestError(null);

    const normalizedName = name.trim().replace(/\s+/g, " ");
    const normalizedIndustry = industry.trim().replace(/\s+/g, " ");
    if (!normalizedName) {
      setNameError("Enter your organization name.");
      return;
    }
    if (normalizedName.length > 120) {
      setNameError("Organization names must be 120 characters or fewer.");
      return;
    }
    if (normalizedIndustry.length > 100) {
      setRequestError("Industry must be 100 characters or fewer.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await createOrganization({
        name: normalizedName,
        ...(normalizedIndustry ? { industry: normalizedIndustry } : {}),
      });
      if (!result.organization || !result.membership) {
        throw new Error("Organization was created but its membership could not be confirmed. Refresh to check its status.");
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("credenza:analytics", {
          detail: {
            name: "organization_created",
            params: { has_industry: Boolean(normalizedIndustry) },
          },
        }));
      }
      await switchActiveWorkspace(result.organization.id).catch(() => undefined);
      setCurrentState(result);
    } catch (cause) {
      if (cause instanceof OrganizationApiError && cause.code === "SLUG_TAKEN") {
        setNameError(cause.message);
      } else if (cause instanceof OrganizationApiError && ["ORGANIZATION_ALREADY_EXISTS", "ORGANIZATION_MEMBERSHIP_EXISTS", "ONBOARDING_IN_PROGRESS"].includes(cause.code ?? "")) {
        try {
          const result = await fetchCurrentOrganization();
          if (result.organization && result.membership) router.replace("/dashboard");
          else setRequestError(cause.message);
        } catch (lookupError) {
          if (lookupError instanceof OrganizationApiError && ["ACTIVE_ORGANIZATION_REQUIRED", "ORGANIZATION_ACCESS_DENIED", "ORGANIZATION_MEMBERSHIP_INACTIVE"].includes(lookupError.code ?? "")) {
            router.replace("/organizations/select");
            return;
          }
          if (lookupError instanceof OrganizationApiError && lookupError.status === 401) {
            router.replace("/login");
            return;
          }
          setRequestError(cause.message);
        }
      } else {
        setRequestError(cause instanceof Error ? cause.message : "Organization setup failed. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f4f7fb] px-5 py-12 text-slate-900">
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-40 h-[26rem] w-[26rem] rounded-full bg-blue-100/70 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 -right-28 h-[30rem] w-[30rem] rounded-full bg-cyan-100/70 blur-3xl" />

      <section className="relative grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-white/80 bg-white shadow-[0_28px_90px_-40px_rgba(15,35,70,0.28)] md:grid-cols-[0.9fr_1.1fr]">
        <div className="flex flex-col justify-between bg-[#10264a] px-8 py-10 text-white sm:px-12 sm:py-14">
          <Link href="/" className="flex w-fit items-center gap-3" aria-label="CREDENZA home">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-lg font-bold text-[#173b70]">C</span>
            <span className="text-sm font-semibold tracking-[0.22em]">CREDENZA</span>
          </Link>
          <div className="my-14 max-w-md">
            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.24em] text-blue-200">Your organization workspace</p>
            <h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">Set up your organization.</h1>
            <p className="mt-6 max-w-sm text-base leading-7 text-blue-100/85">Create your organization to start building a clear home for professional credentials and compliance.</p>
          </div>
          <p className="text-xs text-blue-200/75">You’ll be its first Organization Admin</p>
        </div>

        <div className="flex min-h-[34rem] flex-col justify-center px-8 py-12 sm:px-12">
          <div className="mx-auto w-full max-w-md">
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm font-medium text-blue-700">Organization onboarding</p>
              {auth.status === "authenticated" && (
                <button onClick={() => void handleSignOut()} disabled={signingOut} className="text-sm font-medium text-slate-500 underline underline-offset-4 hover:text-slate-800 disabled:opacity-60">
                  {signingOut ? "Signing out…" : "Sign out"}
                </button>
              )}
            </div>
            {signOutError && <p role="alert" className="mt-3 text-sm text-red-700">{signOutError}</p>}

            {auth.status === "loading" && (
              <div role="status" className="mt-7 flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-4 text-sm text-slate-600">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-blue-700" />
                Checking your sign-in…
              </div>
            )}

            {auth.status === "error" && (
              <div role="alert" className="mt-7 rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm leading-6 text-amber-900">
                <p className="font-semibold">We couldn’t verify your account</p>
                <p className="mt-1">{auth.error}</p>
                <button onClick={() => void auth.refresh()} className="mt-3 font-semibold underline underline-offset-2">Try again</button>
              </div>
            )}

            {auth.status === "unauthenticated" && (
              <div className="mt-7 rounded-xl border border-slate-200 bg-slate-50 p-5">
                <h2 className="text-xl font-semibold">Sign in to continue</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">Organization setup is available after you sign in with Google.</p>
                <Link href="/login" className="mt-5 inline-flex rounded-xl bg-[#173b70] px-5 py-3 text-sm font-semibold text-white hover:bg-[#10264a]">Continue to sign in</Link>
              </div>
            )}

            {auth.status === "authenticated" && state === "checking" && (
              <div role="status" className="mt-7 flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-4 text-sm text-slate-600">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-blue-700" />
                Checking your organization…
              </div>
            )}

            {auth.status === "authenticated" && state === "error" && (
              <div role="alert" className="mt-7 rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm leading-6 text-amber-900">
                <p className="font-semibold">Organization setup couldn’t be loaded</p>
                <p className="mt-1">{requestError}</p>
                <button onClick={() => void reloadCurrentOrganization()} className="mt-3 font-semibold underline underline-offset-2">Try again</button>
              </div>
            )}

            {auth.status === "authenticated" && state === "create" && (
              <>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight">Create your organization</h2>
                <p className="mt-3 text-sm leading-6 text-slate-500">Your Google account will become the first Organization Admin. You can complete the rest of your setup later.</p>
                <form onSubmit={handleCreate} className="mt-7 space-y-5" noValidate>
                  <div>
                    <label htmlFor="organization-name" className="mb-2 block text-sm font-medium text-slate-700">Organization name <span aria-hidden="true" className="text-red-600">*</span></label>
                    <input
                      id="organization-name"
                      name="name"
                      value={name}
                      onChange={(event) => { setName(event.target.value); setNameError(null); }}
                      autoComplete="organization"
                      maxLength={120}
                      required
                      aria-invalid={Boolean(nameError)}
                      aria-describedby={nameError ? "organization-name-error" : undefined}
                      className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                      placeholder="e.g. Northstar Health Group"
                    />
                    {nameError && <p id="organization-name-error" role="alert" className="mt-2 text-sm text-red-700">{nameError}</p>}
                  </div>

                  <div>
                    <label htmlFor="organization-industry" className="mb-2 block text-sm font-medium text-slate-700">Industry <span className="font-normal text-slate-400">(optional)</span></label>
                    <input
                      id="organization-industry"
                      name="industry"
                      value={industry}
                      onChange={(event) => setIndustry(event.target.value)}
                      maxLength={100}
                      className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                      placeholder="e.g. Healthcare"
                    />
                  </div>

                  {requestError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-5 text-red-800">{requestError}</p>}
                  <button type="submit" disabled={submitting} className="flex min-h-12 w-full items-center justify-center rounded-xl bg-[#173b70] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#10264a] disabled:cursor-wait disabled:opacity-60">
                    {submitting ? "Creating organization…" : "Create organization"}
                  </button>
                </form>
              </>
            )}

            {auth.status === "authenticated" && state === "complete" && current?.organization && current.membership && (
              <div className="mt-7 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6">
                <span className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-emerald-800">Setup complete</span>
                <h2 className="mt-4 text-2xl font-semibold tracking-tight">{current.organization.name}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">Your organization is ready and your membership is active.</p>
                <div className="mt-5 flex items-center justify-between gap-4 rounded-xl bg-white px-4 py-3">
                  <span className="text-sm text-slate-500">Your role</span>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">{current.membership.role}</span>
                </div>
                <p className="mt-4 text-xs text-slate-500">Organization slug: <span className="font-medium text-slate-700">{current.organization.slug}</span></p>
                <Link href="/dashboard" className="mt-6 inline-flex rounded-xl bg-[#173b70] px-5 py-3 text-sm font-semibold text-white hover:bg-[#10264a]">Continue to dashboard</Link>
              </div>
            )}

            <p className="mt-10 text-center text-xs text-slate-400">CREDENZA organization onboarding</p>
          </div>
        </div>
      </section>
    </main>
  );
}
