import { fetchWithCsrf, getApiBaseUrl } from "@/services/auth";
import type { FeedbackSubmissionInput, FeedbackSubmissionResult } from "@/types/feedback";

export class FeedbackApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "FeedbackApiError";
    this.status = status;
    this.code = code;
  }
}

export async function submitFeedback(input: FeedbackSubmissionInput): Promise<FeedbackSubmissionResult> {
  const response = await fetchWithCsrf(`${getApiBaseUrl()}/api/feedback`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      rating: input.rating,
      category: input.category,
      comments: input.comments ?? "",
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new FeedbackApiError(payload.error || "Unable to submit feedback.", response.status, payload.code);
  }
  return payload.feedback as FeedbackSubmissionResult;
}
