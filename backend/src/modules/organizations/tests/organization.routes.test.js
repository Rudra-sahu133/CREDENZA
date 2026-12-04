import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { errorHandler } from "../../../middleware/error-handler.js";
import { createApp } from "../../../app.js";
import { createOrganizationRouter } from "../routes/organization.routes.js";

const config = {
  nodeEnv: "test",
  mongoUri: "mongodb://127.0.0.1:27017/credenza-test",
  corsOrigin: "http://localhost:3000",
  frontendUrl: "http://localhost:3000",
  oauthConfigured: false,
  missingOAuthConfiguration: ["GOOGLE_CLIENT_ID"],
};

async function withServer(app, callback) {
  const server = app.listen(0);
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    await callback(baseUrl);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test("organization APIs reject unauthenticated reads and writes", async () => {
  const app = createApp({ config });
  await withServer(app, async (baseUrl) => {
    const current = await fetch(`${baseUrl}/api/organizations/current`);
    assert.equal(current.status, 401);
    assert.deepEqual(await current.json(), { error: "Authentication required" });

    const create = await fetch(`${baseUrl}/api/organizations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Northstar Health" }),
    });
    assert.equal(create.status, 401);
    assert.deepEqual(await create.json(), { error: "Authentication required" });
  });
});

test("organization creation accepts the configured frontend Origin and rejects other origins", async () => {
  let organizationCreateCalls = 0;
  const organizationModel = {
    async findOne() { return null; },
    async create(data) {
      organizationCreateCalls += 1;
      return { _id: "organization-1", ...data, slug: "northstar", createdAt: new Date() };
    },
    async updateOne() { return { matchedCount: 1 }; },
  };
  const membershipModel = {
    async findOne() { return null; },
    async create(data) { return { _id: "membership-1", ...data }; },
    async updateOne() { return { matchedCount: 1 }; },
  };
  const userModel = { async findById(id) { return id === "user-1" ? { _id: id } : null; } };
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.session = { userId: "user-1", csrfToken: "test-csrf-token", save(callback) { callback(null); } };
    next();
  });
  app.use("/api/organizations", createOrganizationRouter({ config, userModel, organizationModel, membershipModel }));
  app.use(errorHandler);

  await withServer(app, async (baseUrl) => {
    const allowed = await fetch(`${baseUrl}/api/organizations`, {
      method: "POST",
      headers: { Origin: config.frontendUrl, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Northstar" }),
    });
    assert.equal(allowed.status, 201);
    assert.equal(organizationCreateCalls, 1);

    const denied = await fetch(`${baseUrl}/api/organizations`, {
      method: "POST",
      headers: { Origin: "https://attacker.example", "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Attacker Org" }),
    });
    assert.equal(denied.status, 403);
    assert.equal((await denied.json()).code, "ORIGIN_NOT_ALLOWED");
    assert.equal(organizationCreateCalls, 1);
  });
});

test("invitation and membership APIs reject unauthenticated requests", async () => {
  const app = createApp({ config });
  await withServer(app, async (baseUrl) => {
    const requests = [
      ["GET", "/api/organizations/available"],
      ["POST", "/api/organizations/active", { organizationId: "507f1f77bcf86cd799439011" }],
      ["POST", "/api/invitations", { email: "person@example.com", role: "STAFF" }],
      ["GET", "/api/invitations"],
      ["POST", "/api/invitations/507f1f77bcf86cd799439011/resend"],
      ["POST", "/api/invitations/507f1f77bcf86cd799439011/revoke"],
      ["POST", "/api/invitations/accept", { token: "x".repeat(43) }],
      ["GET", "/api/memberships"],
      ["PATCH", "/api/memberships/507f1f77bcf86cd799439011/role", { role: "STAFF" }],
      ["PATCH", "/api/memberships/507f1f77bcf86cd799439011/status", { status: "INACTIVE" }],
    ];
    for (const [method, path, body] of requests) {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
      });
      assert.equal(response.status, 401, `${method} ${path}`);
    }
  });
});
