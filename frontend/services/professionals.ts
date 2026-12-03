import { getApiBaseUrl } from "@/services/auth";
import type { Profession, Professional, ProfessionalInput, ProfessionalListResponse, ProfessionalSortField, ProfessionalStatusFilter } from "@/types/professional";

export class ProfessionalApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly code?: string) {
    super(message);
    this.name = "ProfessionalApiError";
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${getApiBaseUrl()}/api/professionals${path}`, {
    ...init,
    credentials: "include",
    cache: "no-store",
    headers: {
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ProfessionalApiError(payload.error || "Professional request failed.", response.status, payload.code);
  }
  return payload as T;
}

export function listProfessionals(input: {
  q: string;
  status: ProfessionalStatusFilter;
  profession?: Profession;
  page: number;
  limit?: number;
  sortBy: ProfessionalSortField;
  sortOrder: "asc" | "desc";
}, signal?: AbortSignal): Promise<ProfessionalListResponse> {
  const query = new URLSearchParams({
    status: input.status,
    page: String(input.page),
    limit: String(input.limit ?? 20),
    sortBy: input.sortBy,
    sortOrder: input.sortOrder,
  });
  if (input.q.trim()) query.set("q", input.q.trim());
  if (input.profession) query.set("profession", input.profession);
  return request(`?${query.toString()}`, { signal });
}

export function getProfessional(id: string, signal?: AbortSignal): Promise<{ professional: Professional }> {
  return request(`/${encodeURIComponent(id)}`, { signal });
}

export function createProfessional(input: ProfessionalInput): Promise<{ professional: Professional }> {
  return request("", { method: "POST", body: JSON.stringify(input) });
}

export function updateProfessional(id: string, input: ProfessionalInput): Promise<{ professional: Professional }> {
  return request(`/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function archiveProfessional(id: string): Promise<{ professional: Professional }> {
  return request(`/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function restoreProfessional(id: string): Promise<{ professional: Professional }> {
  return request(`/${encodeURIComponent(id)}/restore`, { method: "POST" });
}
