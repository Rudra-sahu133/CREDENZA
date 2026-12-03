"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { getGoogleLoginUrl } from "@/services/auth";
import { acceptInvitation } from "@/services/team";

type AcceptedInvitation = { organization: { id: string; name: string }; membership: { id: string; role: string; status: string } };

export default function InvitationAcceptancePage() {
  const auth = useAuth();
  const router = useRouter();
  const [token] = useState(() => {
    if (typeof window === "undefined") return "";
    const queryToken = new URLSearchParams(window.location.search).get("token");
    if (queryToken) return queryToken;
    try { return window.sessionStorage.getItem("credenza.pendingInvitationToken") ?? ""; }
    catch { return ""; }
  });
  const [result, setResult] = useState<AcceptedInvitation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const acceptanceRequest = useRef<{ token: string; promise: Promise<AcceptedInvitation> } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const invitationToken = params.get("token");
    if (invitationToken) {
      try { window.sessionStorage.setItem("credenza.pendingInvitationToken", invitationToken); } catch { /* Continue with in-memory token. */ }
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (auth.status !== "authenticated" || !token) return;
    let active = true;
    void Promise.resolve().then(() => { if (active) setSubmitting(true); });
    let request = acceptanceRequest.current;
    if (!request || request.token !== token) {
      request = {
        token,
        promise: acceptInvitation(token) as Promise<AcceptedInvitation>,
      };
      acceptanceRequest.current = request;
    }
    request.promise.then((value) => {
      if (active) {
        window.sessionStorage.removeItem("credenza.pendingInvitationToken");
        setResult(value);
        router.replace("/dashboard");
      }
    }).catch((cause: unknown) => {
      if (acceptanceRequest.current === request) acceptanceRequest.current = null;
      if (active) setError(cause instanceof Error ? cause.message : "This invitation could not be accepted.");
    }).finally(() => { if (active) setSubmitting(false); });
    return () => { active = false; };
  }, [auth.status, retryAttempt, router, token]);

  const content = !token && auth.status !== "loading"
    ? <div role="alert" className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">This invitation link is missing its token. Ask the organization admin to send it again.</div>
    : null;

  return (
    <main className="grid min-h-screen place-items-center bg-[#f4f7fb] px-5 py-10 text-slate-900">
      <section className="w-full max-w-xl rounded-[2rem] border border-white bg-white p-8 shadow-[0_28px_90px_-40px_rgba(15,35,70,0.28)] sm:p-12">
        <Link href="/" className="text-xs font-semibold tracking-[0.22em] text-blue-800">CREDENZA</Link>
        {result ? <div className="mt-8"><p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Invitation accepted</p><h1 className="mt-3 text-3xl font-semibold">Welcome to {result.organization.name}</h1><p className="mt-3 text-slate-600">Your membership is active with the <strong>{result.membership.role}</strong> role.</p><Link href="/team" className="mt-7 inline-flex rounded-xl bg-[#173b70] px-5 py-3 text-sm font-semibold text-white">Go to team management</Link></div>
          : <><h1 className="mt-8 text-3xl font-semibold">Join an organization</h1><p className="mt-3 text-sm leading-6 text-slate-600">Sign in with the Google account that received this invitation to continue.</p>{content}
            {auth.status === "loading" && <p role="status" className="mt-6 text-sm text-slate-500">Checking your sign-in...</p>}
            {auth.status === "error" && <p role="alert" className="mt-6 text-sm text-red-700">{auth.error}</p>}
            {auth.status === "unauthenticated" && token && <a href={getGoogleLoginUrl("/invitations/accept")} className="mt-7 inline-flex rounded-xl bg-[#173b70] px-5 py-3 text-sm font-semibold text-white">Continue with Google</a>}
            {auth.status === "authenticated" && submitting && <p role="status" className="mt-6 text-sm text-slate-500">Accepting your invitation...</p>}
            {error && <div role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><p>{error}</p><button onClick={() => { setError(null); setRetryAttempt((attempt) => attempt + 1); }} className="mt-3 font-semibold underline">Try again</button></div>}
            {auth.status === "authenticated" && <button onClick={() => void auth.signOut()} className="mt-6 block text-sm font-medium text-slate-500 underline">Sign out and use a different account</button>}
          </>}
      </section>
    </main>
  );
}
