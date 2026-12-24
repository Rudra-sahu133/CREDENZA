import test from "node:test";
import assert from "node:assert/strict";

const { clearCsrfToken, fetchCurrentUser, fetchWithCsrf, getCsrfToken, logout } =
  (await import(new URL("./auth.ts", import.meta.url).href)) as typeof import("./auth");

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("fetchCurrentUser stores csrfToken in memory and clears it on 401", async () => {
  const originalFetch = globalThis.fetch;
  clearCsrfToken();

  try {
    globalThis.fetch = async (url) => {
      assert.ok(String(url).endsWith("/api/auth/me"));
      return jsonResponse({ user: { id: "u1", email: "a@example.com", name: "Ada" }, csrfToken: "tok-1" });
    };
    const user = await fetchCurrentUser();
    assert.equal(user?.id, "u1");
    assert.equal(getCsrfToken(), "tok-1");

    globalThis.fetch = async () => jsonResponse({ error: "Authentication required" }, 401);
    const expired = await fetchCurrentUser();
    assert.equal(expired, null);
    assert.equal(getCsrfToken(), null);
  } finally {
    globalThis.fetch = originalFetch;
    clearCsrfToken();
  }
});

test("fetchWithCsrf hydrates missing token via /api/auth/me and skips header on GET", async () => {
  const originalFetch = globalThis.fetch;
  clearCsrfToken();
  const calls: Array<{ url: string; method: string; csrf: string | null }> = [];

  try {
    globalThis.fetch = async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      const headers = new Headers(init?.headers);
      calls.push({ url, method, csrf: headers.get("X-CSRF-Token") });
      if (url.endsWith("/api/auth/me")) {
        return jsonResponse({ user: { id: "u1" }, csrfToken: "hydrated-token" });
      }
      return jsonResponse({ ok: true }, method === "GET" ? 200 : 201);
    };

    const getRes = await fetchWithCsrf("http://localhost:5000/api/professionals", { method: "GET" });
    assert.equal(getRes.status, 200);
    assert.equal(calls[0].csrf, null);

    const postRes = await fetchWithCsrf("http://localhost:5000/api/professionals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ firstName: "Ada" }),
    });
    assert.equal(postRes.status, 201);
    assert.equal(calls[1].url.endsWith("/api/auth/me"), true);
    assert.equal(calls[2].url.endsWith("/api/professionals"), true);
    assert.equal(calls[2].csrf, "hydrated-token");
  } finally {
    globalThis.fetch = originalFetch;
    clearCsrfToken();
  }
});

test("fetchWithCsrf refreshes token once on 403 CSRF_TOKEN_INVALID and retries", async () => {
  const originalFetch = globalThis.fetch;
  clearCsrfToken();
  const sentTokens: Array<string | null> = [];
  let postAttempt = 0;

  try {
    globalThis.fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/api/auth/me")) {
        return jsonResponse({
          user: { id: "u1" },
          csrfToken: postAttempt === 0 ? "stale-token" : "fresh-token",
        });
      }
      postAttempt += 1;
      const headers = new Headers(init?.headers);
      sentTokens.push(headers.get("X-CSRF-Token"));
      if (postAttempt === 1) {
        return jsonResponse({ error: "Invalid CSRF token", code: "CSRF_TOKEN_INVALID" }, 403);
      }
      return jsonResponse({ ok: true }, 200);
    };

    const res = await fetchWithCsrf("http://localhost:5000/api/workspaces/active", { method: "POST" });
    assert.equal(res.status, 200);
    assert.deepEqual(sentTokens, ["stale-token", "fresh-token"]);
    assert.equal(getCsrfToken(), "fresh-token");
  } finally {
    globalThis.fetch = originalFetch;
    clearCsrfToken();
  }
});

test("fetchWithCsrf clears token on 401 and logout clears token", async () => {
  const originalFetch = globalThis.fetch;
  clearCsrfToken();

  try {
    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/api/auth/me")) {
        return jsonResponse({ user: { id: "u1" }, csrfToken: "tok-expire" });
      }
      return jsonResponse({ error: "Authentication required" }, 401);
    };

    await fetchCurrentUser();
    assert.equal(getCsrfToken(), "tok-expire");

    const res = await fetchWithCsrf("http://localhost:5000/api/courses", { method: "DELETE" });
    assert.equal(res.status, 401);
    assert.equal(getCsrfToken(), null);

    globalThis.fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/api/auth/me")) {
        return jsonResponse({ user: { id: "u1" }, csrfToken: "tok-logout" });
      }
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("X-CSRF-Token"), "tok-logout");
      return new Response(null, { status: 204 });
    };
    await fetchCurrentUser();
    await logout();
    assert.equal(getCsrfToken(), null);
  } finally {
    globalThis.fetch = originalFetch;
    clearCsrfToken();
  }
});

test("fetchCurrentUser dispatches credenza:sign_up or credenza:login exclusively based on flags", async () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  let signUpEvents = 0;
  let loginEvents = 0;

  try {
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        dispatchEvent(event: Event) {
          if (event.type === "credenza:sign_up") signUpEvents += 1;
          if (event.type === "credenza:login") loginEvents += 1;
          return true;
        },
      },
    });

    globalThis.fetch = async () => jsonResponse({ user: { id: "u1" }, csrfToken: "tok-1", justRegistered: false, justLoggedIn: false });
    await fetchCurrentUser();
    assert.equal(signUpEvents, 0);
    assert.equal(loginEvents, 0);

    globalThis.fetch = async () => jsonResponse({ user: { id: "u1" }, csrfToken: "tok-2", justRegistered: true, justLoggedIn: false });
    await fetchCurrentUser();
    assert.equal(signUpEvents, 1);
    assert.equal(loginEvents, 0);

    globalThis.fetch = async () => jsonResponse({ user: { id: "u1" }, csrfToken: "tok-3", justRegistered: false, justLoggedIn: true });
    await fetchCurrentUser();
    assert.equal(signUpEvents, 1);
    assert.equal(loginEvents, 1);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, "window", { configurable: true, value: originalWindow });
    }
    clearCsrfToken();
  }
});
