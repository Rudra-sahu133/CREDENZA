import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../app.js";

const config = {
  nodeEnv: "test",
  port: 0,
  mongoUri: "mongodb://127.0.0.1:27017/credenza_test",
  corsOrigin: "http://localhost:3000",
  frontendUrl: "http://localhost:3000",
  oauthConfigured: false,
  missingOAuthConfiguration: ["GOOGLE_CLIENT_ID"],
};

async function withServer(app, callback) {
  const server = app.listen(0);
  await once(server, "listening");
  try { await callback(`http://127.0.0.1:${server.address().port}`); }
  finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test("strict endpoint limiter returns JSON 429 while ordinary API routes and Helmet headers remain available", async () => {
  const app = createApp({ config, rateLimitOptions: { generalLimit: 3, strictLimit: 1, windowMs: 60_000 } });
  await withServer(app, async (baseUrl) => {
    const first = await fetch(`${baseUrl}/api/auth/google`);
    assert.equal(first.status, 503);

    const blocked = await fetch(`${baseUrl}/api/auth/google`);
    assert.equal(blocked.status, 429);
    assert.deepEqual(await blocked.json(), { error: "Too many requests. Please try again later.", code: "RATE_LIMITED" });
    assert.equal(blocked.headers.get("ratelimit-limit"), "1");
    assert.equal(blocked.headers.get("ratelimit-remaining"), "0");
    assert.equal(blocked.headers.get("x-ratelimit-limit"), null);

    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    assert.equal(health.headers.get("x-content-type-options"), "nosniff");
    assert.ok(health.headers.get("x-frame-options"));
  });
});
