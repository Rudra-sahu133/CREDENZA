import { getApiBaseUrl } from "@/services/auth";
import type { Certificate, CertificateInput, CertificateListResponse, CertificateSortField } from "@/types/certificate";

export class CertificateApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly code?: string) { super(message); this.name = "CertificateApiError"; }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${getApiBaseUrl()}/api/certificates${path}`, {
    ...init, credentials: "include", cache: "no-store",
    headers: { Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new CertificateApiError(payload.error || "Certificate request failed.", response.status, payload.code);
  return payload as T;
}

export function listCertificates(input: { search?: string; professionalId?: string; status?: "ACTIVE" | "INACTIVE" | "ALL"; expiryState?: "VALID" | "DUE_SOON" | "EXPIRED" | "NO_EXPIRY"; page?: number; limit?: number; sortBy?: CertificateSortField; sortOrder?: "asc" | "desc" }, signal?: AbortSignal): Promise<CertificateListResponse> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...input, search: input.search?.trim(), page: input.page ?? 1, limit: input.limit ?? 20, sortBy: input.sortBy ?? "expiryDate", sortOrder: input.sortOrder ?? "asc" })) if (value !== undefined && value !== "") query.set(key, String(value));
  return request(`?${query}`, { signal });
}

export function getCertificate(id: string, signal?: AbortSignal): Promise<{ certificate: Certificate }> { return request(`/${encodeURIComponent(id)}`, { signal }); }
export function createCertificate(input: CertificateInput): Promise<{ certificate: Certificate }> { return request("", { method: "POST", body: JSON.stringify(input) }); }
export function updateCertificate(id: string, input: CertificateInput): Promise<{ certificate: Certificate }> { const fields = { ...input }; delete fields.professionalId; return request(`/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(fields) }); }
export function archiveCertificate(id: string): Promise<{ certificate: Certificate }> { return request(`/${encodeURIComponent(id)}`, { method: "DELETE" }); }

export async function listCertificateProfessionals(signal?: AbortSignal): Promise<{ id: string; firstName: string; lastName: string }[]> {
  const response = await fetch(`${getApiBaseUrl()}/api/professionals?status=ACTIVE&limit=100&sortBy=lastName&sortOrder=asc`, { credentials: "include", cache: "no-store", signal, headers: { Accept: "application/json" } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new CertificateApiError(payload.error || "Professional list request failed.", response.status, payload.code);
  return payload.professionals;
}
