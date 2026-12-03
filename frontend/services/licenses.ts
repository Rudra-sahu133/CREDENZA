import { getApiBaseUrl } from "@/services/auth";
import type { ActiveProfessionalOption, License, LicenseInput, LicenseListResponse, LicenseSortField, LicenseStatusFilter } from "@/types/license";

export class LicenseApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly code?: string) {
    super(message);
    this.name = "LicenseApiError";
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${getApiBaseUrl()}/api/licenses${path}`, {
    ...init,
    credentials: "include",
    cache: "no-store",
    headers: { Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new LicenseApiError(payload.error || "License request failed.", response.status, payload.code);
  return payload as T;
}

export function listLicenses(input: {
  search?: string;
  professionalId?: string;
  status?: LicenseStatusFilter;
  expiryState?: License["expiryState"];
  page?: number;
  limit?: number;
  sortBy?: LicenseSortField;
  sortOrder?: "asc" | "desc";
}, signal?: AbortSignal): Promise<LicenseListResponse> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({
    search: input.search?.trim(), professionalId: input.professionalId, status: input.status,
    expiryState: input.expiryState, page: input.page ?? 1, limit: input.limit ?? 20,
    sortBy: input.sortBy ?? "expiryDate", sortOrder: input.sortOrder ?? "asc",
  })) if (value !== undefined && value !== "" && !(key === "status" && value === "ACTIVE_AND_PENDING")) query.set(key, String(value));
  return request(`?${query.toString()}`, { signal });
}

export function getLicense(id: string, signal?: AbortSignal): Promise<{ license: License }> {
  return request(`/${encodeURIComponent(id)}`, { signal });
}

export function createLicense(input: LicenseInput): Promise<{ license: License }> {
  return request("", { method: "POST", body: JSON.stringify(input) });
}

export function updateLicense(id: string, input: LicenseInput): Promise<{ license: License }> {
  const fields = { ...input };
  delete fields.professionalId;
  return request(`/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(fields) });
}

export function renewLicense(id: string, input: { newExpiryDate: string; notes?: string }): Promise<{ license: License }> {
  return request(`/${encodeURIComponent(id)}/renew`, { method: "POST", body: JSON.stringify(input) });
}

export function archiveLicense(id: string): Promise<{ license: License }> {
  return request(`/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function listActiveProfessionalOptions(signal?: AbortSignal): Promise<ActiveProfessionalOption[]> {
  const response = await fetch(`${getApiBaseUrl()}/api/professionals?status=ACTIVE&limit=100&sortBy=lastName&sortOrder=asc`, {
    credentials: "include", cache: "no-store", signal, headers: { Accept: "application/json" },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new LicenseApiError(payload.error || "Professional list request failed.", response.status, payload.code);
  return payload.professionals;
}
