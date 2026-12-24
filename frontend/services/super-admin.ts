import { getApiBaseUrl } from "@/services/auth";
import type {
  PlatformActivityEvent,
  PlatformDailyAcquisition,
  PlatformFeedbackItem,
  PlatformOrganizationDetail,
  PlatformOrganizationItem,
  PlatformOverview,
  PlatformPagination,
  PlatformReports,
  PlatformUserDetail,
  PlatformUserItem,
} from "@/types/super-admin";

export class SuperAdminApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = "SuperAdminApiError";
  }
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
    signal,
    headers: { Accept: "application/json" },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new SuperAdminApiError(
      payload.error || "Platform admin request failed.",
      response.status,
      payload.code,
    );
  }
  return payload as T;
}

export const fetchPlatformOverview = (signal?: AbortSignal) =>
  getJson<PlatformOverview>("/api/super-admin/overview", signal);

export const fetchPlatformReports = (signal?: AbortSignal) =>
  getJson<PlatformReports>("/api/super-admin/reports", signal);

export const fetchPlatformDailyAcquisition = (days: 7 | 30 = 30, signal?: AbortSignal) =>
  getJson<PlatformDailyAcquisition>(`/api/super-admin/reports/acquisition?days=${days}`, signal);

export const fetchPlatformFeedback = (
  params: { page?: number; limit?: number; category?: string; rating?: string },
  signal?: AbortSignal,
) => {
  const query = new URLSearchParams();
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  if (params.category) query.set("category", params.category);
  if (params.rating) query.set("rating", params.rating);
  return getJson<{ feedback: PlatformFeedbackItem[]; pagination: PlatformPagination }>(
    `/api/super-admin/feedback?${query.toString()}`,
    signal,
  );
};

export const fetchPlatformOrganizations = (
  params: { page?: number; limit?: number; q?: string; status?: string },
  signal?: AbortSignal,
) => {
  const query = new URLSearchParams();
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  if (params.q) query.set("q", params.q);
  if (params.status) query.set("status", params.status);
  return getJson<{ organizations: PlatformOrganizationItem[]; pagination: PlatformPagination }>(
    `/api/super-admin/organizations?${query.toString()}`,
    signal,
  );
};

export const fetchPlatformOrganizationDetail = (organizationId: string) =>
  getJson<PlatformOrganizationDetail>(`/api/super-admin/organizations/${encodeURIComponent(organizationId)}`);

export const fetchPlatformUsers = (
  params: { page?: number; limit?: number; q?: string },
  signal?: AbortSignal,
) => {
  const query = new URLSearchParams();
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  if (params.q) query.set("q", params.q);
  return getJson<{ users: PlatformUserItem[]; pagination: PlatformPagination }>(
    `/api/super-admin/users?${query.toString()}`,
    signal,
  );
};

export const fetchPlatformUserDetail = (userId: string) =>
  getJson<PlatformUserDetail>(`/api/super-admin/users/${encodeURIComponent(userId)}`);

export const fetchPlatformActivity = (limit = 20, signal?: AbortSignal) =>
  getJson<{ events: PlatformActivityEvent[] }>(`/api/super-admin/activity?limit=${limit}`, signal);
