import type { AuthUser } from "@/types/auth";

const apiBaseUrl = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:5000").replace(/\/$/, "");
const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
let csrfTokenMemory: string | null = null;

export function getApiBaseUrl() {
  return apiBaseUrl;
}

export function getCsrfToken() {
  return csrfTokenMemory;
}

export function clearCsrfToken() {
  csrfTokenMemory = null;
}

export class AuthApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "AuthApiError";
    this.status = status;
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

  if (response.status === 401) {
    clearCsrfToken();
    return null;
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new AuthApiError(payload.error || "Unable to check your sign-in status.", response.status);
  }
  csrfTokenMemory = typeof payload.csrfToken === "string" && payload.csrfToken ? payload.csrfToken : null;
  if (typeof window !== "undefined") {
    if (payload.justRegistered === true) {
      window.dispatchEvent(new CustomEvent("credenza:sign_up"));
    } else if (payload.justLoggedIn === true) {
      window.dispatchEvent(new CustomEvent("credenza:login"));
    }
  }
  return payload.user as AuthUser;
}

export async function fetchWithCsrf(input: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  const isUnsafe = UNSAFE_METHODS.has(method);

  if (isUnsafe && !csrfTokenMemory) {
    await fetchCurrentUser().catch(() => null);
  }

  const send = () => {
    const headers = new Headers(init.headers);
    if (!headers.has("Accept")) headers.set("Accept", "application/json");
    if (isUnsafe && csrfTokenMemory && !headers.has("X-CSRF-Token")) {
      headers.set("X-CSRF-Token", csrfTokenMemory);
    }
    return fetch(input, {
      ...init,
      credentials: "include",
      cache: init.cache ?? "no-store",
      headers,
    });
  };

  let response = await send();

  if (isUnsafe && response.status === 403) {
    const cloned = response.clone();
    const payload = await cloned.json().catch(() => ({}));
    if (payload?.code === "CSRF_TOKEN_INVALID") {
      const refreshedUser = await fetchCurrentUser().catch(() => null);
      if (refreshedUser && csrfTokenMemory) {
        response = await send();
      }
    }
  }

  if (response.status === 401) {
    clearCsrfToken();
  }

  return response;
}

export async function logout(): Promise<void> {
  try {
    const response = await fetchWithCsrf(`${apiBaseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Accept: "application/json" },
    });

    if (!response.ok && response.status !== 204) {
      const payload = await response.json().catch(() => ({}));
      throw new AuthApiError(payload.error || "Unable to sign out.", response.status);
    }
  } finally {
    clearCsrfToken();
  }
}
