import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { errorHandler } from "../../../middleware/error-handler.js";
import { createApp } from "../../../app.js";
import { createWorkspaceRouter } from "../routes/workspace.routes.js";

const config = { frontendUrl: "http://localhost:3000" };
const WORKSPACE_ID = "507f1f77bcf86cd799439011";

async function withServer(app, callback) {
  const server = app.listen(0);
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try { await callback(baseUrl); }
  finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

function makeApp({ authenticated = true } = {}) {
  const calls = [];
  const apiService = {
    async listAccessibleWorkspaces(userId) { calls.push(["list", String(userId)]); return { workspaces: [], activeWorkspaceId: null }; },
    async getCurrentWorkspace(userId) { calls.push(["current", String(userId)]); return { workspace: { _id: WORKSPACE_ID, type: "PERSONAL", status: "ACTIVE" }, workspaceRole: "PERSONAL_OWNER" }; },
    async ensurePersonalWorkspace(userId) { calls.push(["ensure", String(userId)]); return { workspace: { _id: WORKSPACE_ID, type: "PERSONAL", status: "ACTIVE" }, workspaceRole: "PERSONAL_OWNER" }; },
    async switchWorkspace(userId, workspaceId) { calls.push(["switch", String(userId), workspaceId]); return { workspace: { _id: workspaceId, type: "PERSONAL", status: "ACTIVE" }, workspaceRole: "PERSONAL_OWNER" }; },
  };
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    if (authenticated) req.session = { userId: "authenticated-user", csrfToken: "test-csrf-token", save(callback) { callback(null); } };
    next();
  });
  app.use("/api/workspaces", createWorkspaceRouter({
    config,
    userModel: { async findById(id) { return id === "authenticated-user" ? { _id: id } : null; } },
    workspaceApiService: apiService,
  }));
  app.use(errorHandler);
  return { app, calls };
}

test("workspace API reads require an authenticated session", async () => {
  const { app } = makeApp({ authenticated: false });
  await withServer(app, async (baseUrl) => {
    for (const path of ["/api/workspaces", "/api/workspaces/current"]) {
      const response = await fetch(`${baseUrl}${path}`);
      assert.equal(response.status, 401);
    }
  });
});

test("createApp registers the Workspace API behind authentication", async () => {
  const app = createApp({ config });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/workspaces`);
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: "Authentication required" });
  });
});

test("workspace reads return service projections for the authenticated user", async () => {
  const { app, calls } = makeApp();
  await withServer(app, async (baseUrl) => {
    const list = await fetch(`${baseUrl}/api/workspaces`);
    assert.equal(list.status, 200);
    assert.deepEqual(await list.json(), { workspaces: [], activeWorkspaceId: null });
    const current = await fetch(`${baseUrl}/api/workspaces/current`);
    assert.equal(current.status, 200);
    assert.deepEqual(await current.json(), {
      workspace: { id: WORKSPACE_ID, type: "PERSONAL", name: "Personal Workspace", status: "ACTIVE" },
      contextRole: "PERSONAL_OWNER",
      organization: null,
      membership: null,
    });
    assert.deepEqual(calls, [["list", "authenticated-user"], ["current", "authenticated-user"]]);
  });
});

test("workspace switching requires configured Origin and accepts only workspaceId", async () => {
  const { app, calls } = makeApp();
  await withServer(app, async (baseUrl) => {
    const noOrigin = await fetch(`${baseUrl}/api/workspaces/active`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ workspaceId: WORKSPACE_ID }),
    });
    assert.equal(noOrigin.status, 403);

    for (const body of [
      {},
      { workspaceId: "invalid" },
      { workspaceId: WORKSPACE_ID, role: "ORG_ADMIN" },
      { workspaceId: WORKSPACE_ID, ownerUserId: "another-user" },
      { workspaceId: WORKSPACE_ID, organizationId: "507f1f77bcf86cd799439012" },
    ]) {
      const response = await fetch(`${baseUrl}/api/workspaces/active`, {
        method: "POST",
        headers: { Origin: config.frontendUrl, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      assert.equal(response.status, 400);
    }

    const selected = await fetch(`${baseUrl}/api/workspaces/active`, {
      method: "POST",
      headers: { Origin: config.frontendUrl, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" },
      body: JSON.stringify({ workspaceId: WORKSPACE_ID }),
    });
    assert.equal(selected.status, 200);
    assert.deepEqual(calls, [["switch", "authenticated-user", WORKSPACE_ID]]);
  });
});

test("Personal ensure rejects client owner, role, or organization fields", async () => {
  const { app, calls } = makeApp();
  await withServer(app, async (baseUrl) => {
    const invalid = await fetch(`${baseUrl}/api/workspaces/personal/ensure`, {
      method: "POST",
      headers: { Origin: config.frontendUrl, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" },
      body: JSON.stringify({ ownerUserId: "another-user", role: "ORG_ADMIN", organizationId: "507f1f77bcf86cd799439012" }),
    });
    assert.equal(invalid.status, 400);
    assert.equal(calls.length, 0);

    const ensured = await fetch(`${baseUrl}/api/workspaces/personal/ensure`, {
      method: "POST", headers: { Origin: config.frontendUrl, "X-CSRF-Token": "test-csrf-token" },
    });
    assert.equal(ensured.status, 200);
    assert.deepEqual(calls, [["ensure", "authenticated-user"]]);
  });
});
