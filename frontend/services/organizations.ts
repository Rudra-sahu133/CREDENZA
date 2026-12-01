import { getApiBaseUrl } from "@/services/auth";
import type { CurrentOrganization } from "@/types/organization";

export class OrganizationApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly code?: string) {
    super(message);
    this.name = "OrganizationApiError";
  }
}

async function readResponse(response: Response) {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new OrganizationApiError(payload.error || "Organization request failed.", response.status, payload.code);
  }
  return payload as CurrentOrganization;
}

export async function fetchCurrentOrganization(): Promise<CurrentOrganization> {
  const response = await fetch(`${getApiBaseUrl()}/api/organizations/current`, {
    credentials: "include",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  return readResponse(response);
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
  return readResponse(response);
}
