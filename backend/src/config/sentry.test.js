import test from "node:test";
import assert from "node:assert/strict";
import { isSentryEnabled, scrubSentryEvent } from "./sentry.js";

test("Sentry remains inactive in test environment without SENTRY_DSN", () => {
  assert.equal(isSentryEnabled(), false);
});

test("scrubSentryEvent strips user, cookies, bodies, query strings, and sensitive headers/extra keys", () => {
  const scrubbed = scrubSentryEvent({
    user: { id: "u1", email: "user@example.com" },
    request: {
      method: "POST",
      url: "https://api.example.com/api/auth/login",
      cookies: { sid: "secret-cookie" },
      data: { password: "secret", token: "abc" },
      query_string: "code=oauth-code",
      headers: {
        Authorization: "Bearer secret",
        Cookie: "__Host-credenza.sid=abc",
        "X-CSRF-Token": "csrf-123",
        "Content-Type": "application/json",
      },
    },
    extra: {
      email: "user@example.com",
      csrfToken: "csrf-123",
      route: "/api/professionals",
    },
  });

  assert.equal("user" in scrubbed, false);
  assert.equal("cookies" in scrubbed.request, false);
  assert.equal("data" in scrubbed.request, false);
  assert.equal("query_string" in scrubbed.request, false);
  assert.deepEqual(scrubbed.request.headers, { "Content-Type": "application/json" });
  assert.deepEqual(scrubbed.extra, {
    email: "[Filtered]",
    csrfToken: "[Filtered]",
    route: "/api/professionals",
  });
});
