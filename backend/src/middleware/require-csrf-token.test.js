import test from "node:test";
import assert from "node:assert/strict";
import { createCsrfToken, requireCsrfToken } from "./require-csrf-token.js";

function run(middleware, { method = "POST", headers = {}, session = {} } = {}) {
  return new Promise((resolve) => {
    const req = {
      method,
      session,
      get(name) {
        return headers[name.toLowerCase()];
      },
    };
    middleware(req, {}, (error) => resolve(error));
  });
}

test("safe methods bypass CSRF token validation", async () => {
  const middleware = requireCsrfToken();
  for (const method of ["GET", "HEAD", "OPTIONS"]) {
    assert.equal(await run(middleware, { method }), undefined);
  }
});

test("missing, malformed, unequal-length, and mismatched CSRF tokens are rejected with 403", async () => {
  const middleware = requireCsrfToken();
  const validToken = createCsrfToken();

  for (const attempt of [
    { session: { csrfToken: validToken }, headers: {} },
    { session: {}, headers: { "x-csrf-token": validToken } },
    { session: { csrfToken: validToken }, headers: { "x-csrf-token": "short" } },
    { session: { csrfToken: validToken }, headers: { "x-csrf-token": "x".repeat(300) } },
    { session: { csrfToken: validToken }, headers: { "x-csrf-token": "a".repeat(validToken.length) } },
  ]) {
    const err = await run(middleware, { method: "POST", ...attempt });
    assert.equal(err.status, 403);
    assert.equal(err.code, "CSRF_TOKEN_INVALID");
  }
});

test("matching CSRF token succeeds for state-changing requests", async () => {
  const middleware = requireCsrfToken();
  const token = createCsrfToken();
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    const err = await run(middleware, {
      method,
      session: { userId: "u1", csrfToken: token },
      headers: { "x-csrf-token": token },
    });
    assert.equal(err, undefined);
  }
});

test("allowUnauthenticated only skips CSRF when session has no userId (logout with expired session)", async () => {
  const middleware = requireCsrfToken({ allowUnauthenticated: true });
  assert.equal(await run(middleware, { method: "POST", session: {} }), undefined);

  const err = await run(middleware, { method: "POST", session: { userId: "u1", csrfToken: createCsrfToken() } });
  assert.equal(err.status, 403);
  assert.equal(err.code, "CSRF_TOKEN_INVALID");
});
