"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getGoogleLoginUrl } from "@/services/auth";
import { fetchCurrentOrganization, OrganizationApiError } from "@/services/organizations";
import { useAuth } from "@/hooks/use-auth";

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" transform="translate(0 4)" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 37.96 46.98 31.89 46.98 24.55Z" />
      <path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a23.9 23.9 0 0 0 0 21.56l7.98-6.19Z" transform="translate(0 4)" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.9 2.3-8.18 2.3-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const { status, user, error, refresh, signOut } = useAuth();
  const [actionError, setActionError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [routingError, setRoutingError] = useState<string | null>(null);

  const routeAuthenticatedUser = useCallback(async () => {
    setRoutingError(null);
    try {
      const current = await fetchCurrentOrganization();
      router.replace(current.organization && current.membership ? "/dashboard" : "/onboarding");
    } catch (cause) {
      if (cause instanceof OrganizationApiError && ["ACTIVE_ORGANIZATION_REQUIRED", "ORGANIZATION_ACCESS_DENIED", "ORGANIZATION_MEMBERSHIP_INACTIVE"].includes(cause.code ?? "")) {
        router.replace("/organizations/select");
      } else if (cause instanceof OrganizationApiError && cause.status === 401) {
        await refresh();
      } else {
        setRoutingError(cause instanceof Error ? cause.message : "Unable to load your organization access.");
      }
    }
  }, [refresh, router]);

  useEffect(() => {
    if (status === "authenticated") void Promise.resolve().then(routeAuthenticatedUser);
  }, [routeAuthenticatedUser, status]);

  async function handleSignOut() {
    setSigningOut(true);
    setActionError(null);
    try {
      await signOut();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Unable to sign out. Please retry.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f4f7fb] px-5 py-12 text-slate-900">
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-40 h-[26rem] w-[26rem] rounded-full bg-blue-100/70 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 -right-28 h-[30rem] w-[30rem] rounded-full bg-cyan-100/70 blur-3xl" />

      <section className="relative grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-white/80 bg-white shadow-[0_28px_90px_-40px_rgba(15,35,70,0.28)] md:grid-cols-[1.05fr_0.95fr]">
        <div className="flex flex-col justify-between bg-[#10264a] px-8 py-10 text-white sm:px-12 sm:py-14">
          <Link href="/" className="flex w-fit items-center gap-3" aria-label="CREDENZA home">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-lg font-bold text-[#173b70]">C</span>
            <span className="text-sm font-semibold tracking-[0.22em]">CREDENZA</span>
          </Link>
          <div className="my-14 max-w-md">
            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.24em] text-blue-200">Credentials, clearly managed</p>
            <h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">A more confident way to stay credentialed.</h1>
            <p className="mt-6 max-w-sm text-base leading-7 text-blue-100/85">Sign in to continue to your CREDENZA organization workspace.</p>
          </div>
          <p className="text-xs text-blue-200/75">Secure access for professional teams</p>
        </div>

        <div className="flex min-h-[34rem] flex-col justify-center px-8 py-12 sm:px-12">
          <div className="mx-auto w-full max-w-sm">
            <p className="text-sm font-medium text-blue-700">Welcome to CREDENZA</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight">Sign in to your account</h2>
            <p className="mt-3 text-sm leading-6 text-slate-500">Use your Google account to securely access CREDENZA.</p>

            {status === "loading" && (
              <div role="status" className="mt-8 flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-4 text-sm text-slate-600">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-blue-700" />
                Checking your sign-in status…
              </div>
            )}

            {status === "error" && (
              <div role="alert" className="mt-8 rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm leading-6 text-amber-900">
                <p className="font-semibold">Sign-in is currently unavailable</p>
                <p className="mt-1">{error}</p>
                <button onClick={() => void refresh()} className="mt-3 font-semibold underline underline-offset-2">Try again</button>
              </div>
            )}

            {status === "unauthenticated" && (
              <div className="mt-8">
                <a href={getGoogleLoginUrl()} className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
                  <GoogleMark />
                  Continue with Google
                </a>
                <p className="mt-5 text-center text-xs leading-5 text-slate-500">By continuing, you’ll be redirected to Google to verify your identity.</p>
              </div>
            )}

            {status === "authenticated" && user && (
              <div className="mt-8 rounded-2xl border border-slate-200 bg-slate-50 p-5">
                <div className="flex items-center gap-4">
                  {user.picture ? <Image src={user.picture} alt="" width={48} height={48} unoptimized className="h-12 w-12 rounded-full object-cover" /> : <span className="grid h-12 w-12 place-items-center rounded-full bg-blue-100 font-semibold text-blue-800">{user.name.slice(0, 1).toUpperCase()}</span>}
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{user.name}</p>
                    <p className="truncate text-sm text-slate-500">{user.email}</p>
                  </div>
                </div>
                <p className="mt-5 rounded-lg bg-white px-3 py-2 text-sm leading-5 text-slate-600">Your account is signed in. Checking your organization access…</p>
                {routingError && <div role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-900"><p>{routingError}</p><button onClick={() => void routeAuthenticatedUser()} className="mt-2 font-semibold underline">Try again</button></div>}
                {actionError && <p role="alert" className="mt-3 text-sm text-red-700">{actionError}</p>}
                <button onClick={() => void handleSignOut()} disabled={signingOut} className="mt-5 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-white disabled:cursor-wait disabled:opacity-60">
                  {signingOut ? "Signing out…" : "Sign out"}
                </button>
              </div>
            )}

            <p className="mt-10 text-center text-xs text-slate-400">CREDENZA authentication foundation</p>
          </div>
        </div>
      </section>
    </main>
  );
}
