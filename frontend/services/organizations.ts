import { getApiBaseUrl } from "@/services/auth";
import type { CurrentOrganization, OrganizationChoices } from "@/types/organization";

export class OrganizationApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly code?: string) {
    super(message);
    this.name = "OrganizationApiError";
  }
}

async function readResponse<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new OrganizationApiError(payload.error || "Organization request failed.", response.status, payload.code);
  }
  return payload as T;
}

export async function fetchCurrentOrganization(): Promise<CurrentOrganization> {
  const response = await fetch(`${getApiBaseUrl()}/api/organizations/current`, {
    credentials: "include",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  return readResponse<CurrentOrganization>(response);
}

export async function createOrganization(input: { name: string; industry?: string }): Promise<CurrentOrganization> {
  const response = await fetch(`${getApiBaseUrl()}/api/organizations`, {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
  return readResponse<CurrentOrganization>(response);
}

export async function fetchOrganizationChoices(): Promise<OrganizationChoices> {
  const response = await fetch(`${getApiBaseUrl()}/api/organizations/available`, {
    credentials: "include",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  return readResponse<OrganizationChoices>(response);
}

export async function selectActiveOrganization(organizationId: string): Promise<CurrentOrganization> {
  const response = await fetch(`${getApiBaseUrl()}/api/organizations/active`, {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ organizationId }),
  });
  return readResponse<CurrentOrganization>(response);
}
