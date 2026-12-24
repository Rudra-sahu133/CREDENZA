"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/hooks/use-auth";
import { FeedbackApiError, submitFeedback } from "@/services/feedback";
import { fetchCurrentWorkspace, isStaleWorkspaceError, WorkspaceApiError } from "@/services/workspaces";
import { FEEDBACK_CATEGORY_LABELS, type FeedbackCategory } from "@/types/feedback";
import type { WorkspaceContext } from "@/types/workspace";

const CATEGORIES: FeedbackCategory[] = ["GENERAL", "BUG", "FEATURE_REQUEST", "UI_UX"];

export default function FeedbackPage() {
  const auth = useAuth();
  const router = useRouter();
  const [context, setContext] = useState<WorkspaceContext | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(true);
  const [rating, setRating] = useState<number>(5);
  const [category, setCategory] = useState<FeedbackCategory>("GENERAL");
  const [comments, setComments] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    setError(null);
    try {
      setContext(await fetchCurrentWorkspace());
    } catch (cause) {
      if (cause instanceof WorkspaceApiError && cause.status === 401) {
        router.replace("/login");
        return;
      }
      if (isStaleWorkspaceError(cause)) {
        router.replace("/organizations/select");
        return;
      }
      setError(cause instanceof Error ? cause.message : "Unable to load workspace context.");
    } finally {
      setLoadingWorkspace(false);
    }
  }, [router]);

  useEffect(() => {
    if (auth.status === "unauthenticated") router.replace("/login");
    else if (auth.status === "authenticated") void Promise.resolve().then(loadWorkspace);
  }, [auth.status, loadWorkspace, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (comments.trim().length > 1000) {
      setError("Comments must be 1000 characters or fewer.");
      return;
    }

    setSubmitting(true);
    try {
      await submitFeedback({ rating, category, comments });
      setComments("");
      setRating(5);
      setCategory("GENERAL");
      setSuccessMessage("Thank you. Your feedback has been recorded for the active workspace.");
    } catch (cause) {
      if (cause instanceof FeedbackApiError && cause.status === 401) {
        router.replace("/login");
        return;
      }
      setError(cause instanceof Error ? cause.message : "Unable to submit feedback.");
    } finally {
      setSubmitting(false);
    }
  }

  if (auth.status === "loading" || (auth.status === "authenticated" && loadingWorkspace)) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f4f7fb] text-sm text-slate-600" role="status">
        Loading feedback form…
      </main>
    );
  }

  if (auth.status !== "authenticated") {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f4f7fb] p-6">
        <Link href="/login" className="rounded-xl bg-[#173b70] px-5 py-3 text-sm font-semibold text-white">
          Sign in to share feedback
        </Link>
      </main>
    );
  }

  return (
    <AppShell
      organizationName={context?.workspace.name ?? "Personal Workspace"}
      userName={auth.user?.name ?? "Account"}
      role={context?.contextRole ?? "Member"}
      workspaceType={context?.workspace.type ?? null}
      isSuperAdmin={Boolean(auth.user?.isSuperAdmin)}
      onWorkspaceChanged={(next) => {
        setContext(next);
        setSuccessMessage(null);
      }}
      onSignOut={async () => {
        await auth.signOut();
        router.replace("/login");
      }}
    >
      <main className="mx-auto max-w-3xl">
        <header className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-800">Workspace Feedback</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Share Feedback</h1>
          <p className="mt-1 text-sm text-slate-600">
            Submit product feedback for{" "}
            <span className="font-semibold text-slate-900">{context?.workspace.name ?? "your active workspace"}</span>.
          </p>
        </header>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          {successMessage && (
            <div role="status" className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
              {successMessage}
            </div>
          )}

          {error && (
            <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-6">
            <div>
              <label className="block text-sm font-semibold text-slate-900">Rating</label>
              <p className="mt-0.5 text-xs text-slate-500">Select a score from 1 (poor) to 5 (excellent).</p>
              <div role="radiogroup" aria-label="Feedback rating" className="mt-3 flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={rating === value}
                    onClick={() => setRating(value)}
                    className={`min-w-[3.25rem] rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                      rating === value
                        ? "border-[#173b70] bg-[#173b70] text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {value} ★
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="feedback-category" className="block text-sm font-semibold text-slate-900">
                Category
              </label>
              <select
                id="feedback-category"
                value={category}
                onChange={(event) => setCategory(event.target.value as FeedbackCategory)}
                className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#173b70] focus:outline-none"
              >
                {CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {FEEDBACK_CATEGORY_LABELS[item]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="feedback-comments" className="block text-sm font-semibold text-slate-900">
                  Comments <span className="font-normal text-slate-500">(optional)</span>
                </label>
                <span className="text-xs text-slate-500">{comments.length} / 1000</span>
              </div>
              <textarea
                id="feedback-comments"
                rows={4}
                maxLength={1000}
                value={comments}
                onChange={(event) => setComments(event.target.value)}
                placeholder="Share details about what works well or what we should improve..."
                className="mt-2 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#173b70] focus:outline-none"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-[#173b70] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#10264a] disabled:opacity-50"
              >
                {submitting ? "Submitting…" : "Submit Feedback"}
              </button>
            </div>
          </form>
        </section>
      </main>
    </AppShell>
  );
}
