import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { createApp } from "../app.js";
import { createApiRateLimiters } from "./api-rate-limit.js";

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

test("OAuth routes allow 60 requests each before 429 while ordinary API routes and Helmet headers remain available", async () => {
  const app = createApp({ config, rateLimitOptions: { generalLimit: 200, oauthLimit: 60, writeFailureLimit: 2, windowMs: 60_000 } });
  await withServer(app, async (baseUrl) => {
    for (const path of ["/api/auth/google", "/api/auth/google/callback"]) {
      for (let requestNumber = 0; requestNumber < 60; requestNumber += 1) {
        const response = await fetch(`${baseUrl}${path}`);
        assert.equal(response.status, 503, `${path} request ${requestNumber + 1} should be under its limit`);
        await response.arrayBuffer();
      }

      const blocked = await fetch(`${baseUrl}${path}`);
      assert.equal(blocked.status, 429);
      assert.deepEqual(await blocked.json(), { error: "Too many requests. Please try again later.", code: "RATE_LIMITED" });
      assert.equal(blocked.headers.get("ratelimit-limit"), "60");
      assert.equal(blocked.headers.get("ratelimit-remaining"), "0");
      assert.equal(blocked.headers.get("x-ratelimit-limit"), null);
    }

    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    assert.equal(health.headers.get("x-content-type-options"), "nosniff");
    assert.ok(health.headers.get("x-frame-options"));
  });
});

test("invitation acceptance and organization creation count non-2xx responses, not successes", async () => {
  const app = express();
  app.use(express.json());
  const { writeFailures } = createApiRateLimiters({ writeFailureLimit: 2, windowMs: 60_000 });
  app.post("/api/invitations/accept", writeFailures, (req, res) => res.status(req.body.status).json({ status: req.body.status }));
  app.post("/api/organizations", writeFailures, (req, res) => res.status(req.body.status).json({ status: req.body.status }));

  await withServer(app, async (baseUrl) => {
    for (const [path, status] of [["/api/invitations/accept", 200], ["/api/organizations", 201]]) {
      const response = await fetch(`${baseUrl}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
      assert.equal(response.status, status);
    }
    for (const [path, status] of [["/api/invitations/accept", 302], ["/api/organizations", 401]]) {
      const response = await fetch(`${baseUrl}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
      assert.equal(response.status, status);
    }
    const blocked = await fetch(`${baseUrl}/api/organizations`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: 401 }) });
    assert.equal(blocked.status, 429);
    assert.deepEqual(await blocked.json(), { error: "Too many requests. Please try again later.", code: "RATE_LIMITED" });
  });
});
