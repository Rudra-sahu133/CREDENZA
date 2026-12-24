"use client";

import { useCallback, useEffect, useState } from "react";
import { SuperAdminShell } from "@/components/super-admin/super-admin-shell";
import { fetchPlatformFeedback } from "@/services/super-admin";
import { FEEDBACK_CATEGORY_LABELS, type FeedbackCategory } from "@/types/feedback";
import type { PlatformFeedbackItem, PlatformPagination } from "@/types/super-admin";

const CATEGORY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "ALL", label: "All categories" },
  { value: "GENERAL", label: FEEDBACK_CATEGORY_LABELS.GENERAL },
  { value: "BUG", label: FEEDBACK_CATEGORY_LABELS.BUG },
  { value: "FEATURE_REQUEST", label: FEEDBACK_CATEGORY_LABELS.FEATURE_REQUEST },
  { value: "UI_UX", label: FEEDBACK_CATEGORY_LABELS.UI_UX },
];

export default function SuperAdminFeedbackPage() {
  const [items, setItems] = useState<PlatformFeedbackItem[]>([]);
  const [pagination, setPagination] = useState<PlatformPagination>({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [category, setCategory] = useState("ALL");
  const [rating, setRating] = useState("ALL");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchPlatformFeedback({ page, limit: 20, category, rating });
      setItems(result.feedback);
      setPagination(result.pagination);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load customer feedback.");
    } finally {
      setLoading(false);
    }
  }, [category, page, rating]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  return (
    <SuperAdminShell>
      <main className="mx-auto max-w-7xl">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-800">Platform Control Center</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Customer Feedback</h1>
            <p className="mt-1 text-sm text-slate-500">
              Read-only feedback submitted across workspaces without personal user information.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter by category"
              value={category}
              onChange={(event) => {
                setCategory(event.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by rating"
              value={rating}
              onChange={(event) => {
                setRating(event.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="ALL">All ratings</option>
              <option value="5">5 stars</option>
              <option value="4">4 stars</option>
              <option value="3">3 stars</option>
              <option value="2">2 stars</option>
              <option value="1">1 star</option>
            </select>
          </div>
        </header>

        {error && (
          <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {loading ? (
          <p role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
            Loading customer feedback…
          </p>
        ) : items.length === 0 ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">No feedback matches the selected filters</h2>
            <p className="mt-1 text-sm text-slate-500">Submitted workspace feedback will appear here.</p>
          </section>
        ) : (
          <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Rating</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Workspace</th>
                  <th className="px-4 py-3">Comments</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                      {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-amber-700">
                      {item.rating} / 5
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-800">
                        {FEEDBACK_CATEGORY_LABELS[item.category as FeedbackCategory] ?? item.category}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                      {item.workspaceLabel}
                    </td>
                    <td className="max-w-md px-4 py-3 text-slate-700">
                      {item.comments ? item.comments : <span className="text-slate-400">No comments</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
                <span>
                  Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </section>
        )}
      </main>
    </SuperAdminShell>
  );
}
