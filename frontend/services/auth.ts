import type { AuthUser } from "@/types/auth";

const apiBaseUrl = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:5000").replace(/\/$/, "");

export function getApiBaseUrl() {
  return apiBaseUrl;
}

export class AuthApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "AuthApiError";
  }
}

export function getGoogleLoginUrl(returnTo?: string) {
  const loginUrl = new URL(`${apiBaseUrl}/api/auth/google`);
  if (returnTo) loginUrl.searchParams.set("returnTo", returnTo);
  return loginUrl.toString();
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  const response = await fetch(`${apiBaseUrl}/api/auth/me`, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });

  if (response.status === 401) return null;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new AuthApiError(payload.error || "Unable to check your sign-in status.", response.status);
  }
  return payload.user as AuthUser;
}

export async function logout(): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/api/auth/logout`, {
    method: "POST",
    credentials: "include",
    headers: { Accept: "application/json" },
  });

  if (!response.ok && response.status !== 204) {
    const payload = await response.json().catch(() => ({}));
    throw new AuthApiError(payload.error || "Unable to sign out.", response.status);
  }
}
