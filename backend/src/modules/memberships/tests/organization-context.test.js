import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import mongoose from "mongoose";
import express from "express";
import { requireOrganizationMembership } from "../../../middleware/require-organization-membership.js";
import { createApp } from "../../../app.js";
import { createWorkspaceService } from "../../workspaces/services/workspace.service.js";
import { createWorkspaceAccessService } from "../../workspaces/services/workspace-access.service.js";
import {
  createWorkspaceContextService,
  createWorkspaceProvisioningReadiness,
} from "../../workspaces/services/workspace-context.service.js";

const ORG_ID = "507f1f77bcf86cd799439011";
const ORG_ID_2 = "507f1f77bcf86cd799439022";
const USER_ID = "507f1f77bcf86cd799439012";
const PERSONAL_ID = "507f1f77bcf86cd799439013";

function runMiddleware(middleware, req) {
  return new Promise((resolve) => {
    middleware(req, {}, (error) => resolve(error));
  });
}

function makeWorkspaceContextHarness({
  organizations = [{ _id: new mongoose.Types.ObjectId(ORG_ID), name: "Org One", status: "ACTIVE" }],
  memberships = [{ user: new mongoose.Types.ObjectId(USER_ID), organization: new mongoose.Types.ObjectId(ORG_ID), role: "OPERATIONS", status: "ACTIVE" }],
  workspaces = [],
  provisioningEnabled = true,
  nodeEnv = "test",
} = {}) {
  const same = (a, b) => a != null && b != null && String(a) === String(b);
  const orgRecords = [...organizations];
  const membershipRecords = [...memberships];
  const workspaceRecords = [...workspaces];

  const userModel = { async findById(id) { return same(id, USER_ID) ? { _id: new mongoose.Types.ObjectId(USER_ID) } : null; }, async findOne(q) { return same(q._id, USER_ID) ? { _id: new mongoose.Types.ObjectId(USER_ID) } : null; } };
  const organizationModel = {
    async findOne(query) {
      return orgRecords.find((org) => (!query._id || same(org._id, query._id)) && (!query.status || org.status === query.status)) ?? null;
    },
  };
  const membershipModel = {
    find(query) {
      const matched = membershipRecords.filter((m) => (!query.user || same(m.user, query.user)) && (!query.status || m.status === query.status));
      return { async limit(n) { return matched.slice(0, n); } };
    },
    async findOne(query) {
      return membershipRecords.find((m) => (!query.user || same(m.user, query.user)) && (!query.organization || same(m.organization, query.organization)) && (!query.status || m.status === query.status)) ?? null;
    },
  };
  const workspaceModel = {
    async findOne(query) {
      return workspaceRecords.find((w) => {
        if (query._id && !same(w._id, query._id)) return false;
        if (query.type && w.type !== query.type) return false;
        if (query.ownerUserId && !same(w.ownerUserId, query.ownerUserId)) return false;
        if (query.organizationId && !same(w.organizationId, query.organizationId)) return false;
        return true;
      }) ?? null;
    },
    async create(doc) {
      const created = { ...doc };
      workspaceRecords.push(created);
      return created;
    },
    async updateOne(filter, update) {
      const found = workspaceRecords.find((w) => same(w._id, filter._id) && w.status === filter.status);
      if (!found) return { matchedCount: 0 };
      Object.assign(found, update.$set);
      return { matchedCount: 1 };
    },
  };

  const workspaceProvisioningService = createWorkspaceService({ workspaceModel, userModel, organizationModel });
  const workspaceAccessService = createWorkspaceAccessService({ workspaceModel, organizationModel, membershipModel });
  const workspaceContextService = createWorkspaceContextService({
    workspaceModel,
    organizationModel,
    membershipModel,
    workspaceProvisioningService,
    workspaceAccessService,
    provisioningReadiness: createWorkspaceProvisioningReadiness({
      nodeEnv,
      workspaceProvisioningEnabled: provisioningEnabled,
      workspaceIndexesReady: provisioningEnabled,
    }),
  });

  return {
    userModel,
    organizationModel,
    membershipModel,
    workspaceModel,
    workspaceContextService,
    workspaceRecords,
  };
}

test("organization context comes from server session and an active membership, not request parameters", async () => {
  const membership = { user: "user-1", organization: ORG_ID, role: "STAFF", status: "ACTIVE" };
  const middleware = requireOrganizationMembership({
    membershipModel: { async findOne(filter) { assert.equal(filter.organization, ORG_ID); return membership; } },
    organizationModel: { async findOne(filter) { assert.equal(filter._id, ORG_ID); return { _id: ORG_ID, status: "ACTIVE" }; } },
  });
  const req = { authenticatedUser: { _id: "user-1" }, session: { userId: "user-1", activeOrganizationId: ORG_ID }, params: { organizationId: "untrusted-org" } };
  const error = await runMiddleware(middleware, req);
  assert.equal(error, undefined);
  assert.equal(req.organization._id, ORG_ID);
  assert.equal(req.organizationMembership, membership);
});

test("users with multiple memberships require an active server-side organization context", async () => {
  const middleware = requireOrganizationMembership({
    membershipModel: { find() { return { limit: async () => [{ organization: ORG_ID }, { organization: "507f1f77bcf86cd799439099" }] }; } },
    organizationModel: {},
  });
  const error = await runMiddleware(middleware, { authenticatedUser: { _id: "user-1" }, session: {} });
  assert.equal(error.status, 409);
  assert.equal(error.code, "ACTIVE_ORGANIZATION_REQUIRED");
});

test("a session organization without a current active membership is denied", async () => {
  const middleware = requireOrganizationMembership({
    membershipModel: { async findOne() { return null; } },
    organizationModel: {},
  });
  const error = await runMiddleware(middleware, { authenticatedUser: { _id: "user-1" }, session: { activeOrganizationId: ORG_ID } });
  assert.equal(error.status, 403);
  assert.equal(error.code, "ORGANIZATION_ACCESS_DENIED");
});

test("valid Organization Workspace session resolves organization and verified membership role", async () => {
  const harness = makeWorkspaceContextHarness({
    memberships: [{ user: new mongoose.Types.ObjectId(USER_ID), organization: new mongoose.Types.ObjectId(ORG_ID), role: "STAFF", status: "ACTIVE" }],
    workspaces: [{ _id: new mongoose.Types.ObjectId(ORG_ID), type: "ORGANIZATION", status: "ACTIVE", ownerUserId: null, organizationId: new mongoose.Types.ObjectId(ORG_ID) }],
  });
  const middleware = requireOrganizationMembership(harness);
  const req = {
    authenticatedUser: { _id: USER_ID },
    session: { workspaceContextVersion: 1, activeWorkspaceId: ORG_ID, activeOrganizationId: ORG_ID, role: "ORG_ADMIN" },
    body: { organizationId: ORG_ID_2, role: "ORG_ADMIN" },
  };
  const error = await runMiddleware(middleware, req);
  assert.equal(error, undefined);
  assert.equal(String(req.organization._id), ORG_ID);
  assert.equal(req.organizationMembership.role, "STAFF");
  assert.equal(req.workspaceContext.workspaceRole, "STAFF");
});

test("Personal Workspace is denied access to organization-only routes", async () => {
  const harness = makeWorkspaceContextHarness({
    workspaces: [{ _id: new mongoose.Types.ObjectId(PERSONAL_ID), type: "PERSONAL", status: "ACTIVE", ownerUserId: new mongoose.Types.ObjectId(USER_ID), organizationId: null }],
  });
  const middleware = requireOrganizationMembership(harness);
  const req = {
    authenticatedUser: { _id: USER_ID },
    session: { workspaceContextVersion: 1, activeWorkspaceId: PERSONAL_ID },
  };
  const error = await runMiddleware(middleware, req);
  assert.equal(error.status, 403);
  assert.equal(error.code, "ORGANIZATION_WORKSPACE_REQUIRED");
  assert.equal(req.organization, undefined);
  assert.equal(req.organizationMembership, undefined);
});

test("workspace-aware Organization access denies missing or inactive Membership without fallback", async () => {
  for (const memberships of [
    [{ user: new mongoose.Types.ObjectId(USER_ID), organization: new mongoose.Types.ObjectId(ORG_ID_2), role: "ORG_ADMIN", status: "ACTIVE" }],
    [
      { user: new mongoose.Types.ObjectId(USER_ID), organization: new mongoose.Types.ObjectId(ORG_ID), role: "ORG_ADMIN", status: "INACTIVE" },
      { user: new mongoose.Types.ObjectId(USER_ID), organization: new mongoose.Types.ObjectId(ORG_ID_2), role: "ORG_ADMIN", status: "ACTIVE" },
    ],
  ]) {
    const harness = makeWorkspaceContextHarness({
      organizations: [
        { _id: new mongoose.Types.ObjectId(ORG_ID), name: "Org One", status: "ACTIVE" },
        { _id: new mongoose.Types.ObjectId(ORG_ID_2), name: "Org Two", status: "ACTIVE" },
      ],
      memberships,
      workspaces: [{ _id: new mongoose.Types.ObjectId(ORG_ID), type: "ORGANIZATION", status: "ACTIVE", ownerUserId: null, organizationId: new mongoose.Types.ObjectId(ORG_ID) }],
    });
    const middleware = requireOrganizationMembership(harness);
    const error = await runMiddleware(middleware, {
      authenticatedUser: { _id: USER_ID },
      session: { workspaceContextVersion: 1, activeWorkspaceId: ORG_ID, activeOrganizationId: ORG_ID },
    });
    assert.equal(error.code, "ORGANIZATION_ACCESS_DENIED");
  }
});

test("workspace-aware Organization access denies inactive Organization without fallback", async () => {
  const harness = makeWorkspaceContextHarness({
    organizations: [
      { _id: new mongoose.Types.ObjectId(ORG_ID), name: "Org One", status: "INACTIVE" },
      { _id: new mongoose.Types.ObjectId(ORG_ID_2), name: "Org Two", status: "ACTIVE" },
    ],
    memberships: [
      { user: new mongoose.Types.ObjectId(USER_ID), organization: new mongoose.Types.ObjectId(ORG_ID), role: "ORG_ADMIN", status: "ACTIVE" },
      { user: new mongoose.Types.ObjectId(USER_ID), organization: new mongoose.Types.ObjectId(ORG_ID_2), role: "ORG_ADMIN", status: "ACTIVE" },
    ],
    workspaces: [{ _id: new mongoose.Types.ObjectId(ORG_ID), type: "ORGANIZATION", status: "ACTIVE", ownerUserId: null, organizationId: new mongoose.Types.ObjectId(ORG_ID) }],
  });
  const middleware = requireOrganizationMembership(harness);
  const error = await runMiddleware(middleware, {
    authenticatedUser: { _id: USER_ID },
    session: { workspaceContextVersion: 1, activeWorkspaceId: ORG_ID, activeOrganizationId: ORG_ID },
  });
  assert.equal(error.code, "ORGANIZATION_ACCESS_DENIED");
});

test("workspace-aware stale, uninitialized, and invalid contexts fail safely without fallback", async () => {
  const harness = makeWorkspaceContextHarness({
    workspaces: [{ _id: new mongoose.Types.ObjectId(ORG_ID), type: "ORGANIZATION", status: "ACTIVE", ownerUserId: null, organizationId: new mongoose.Types.ObjectId(ORG_ID) }],
  });
  const middleware = requireOrganizationMembership(harness);

  const mismatchedOrg = await runMiddleware(middleware, {
    authenticatedUser: { _id: USER_ID },
    session: { workspaceContextVersion: 1, activeWorkspaceId: ORG_ID, activeOrganizationId: ORG_ID_2 },
  });
  assert.equal(mismatchedOrg.status, 409);
  assert.equal(mismatchedOrg.code, "WORKSPACE_CONTEXT_STALE");

  const missingWorkspace = await runMiddleware(middleware, {
    authenticatedUser: { _id: USER_ID },
    session: { workspaceContextVersion: 1, activeWorkspaceId: ORG_ID_2, activeOrganizationId: ORG_ID_2 },
  });
  assert.equal(missingWorkspace.status, 404);
  assert.equal(missingWorkspace.code, "WORKSPACE_NOT_FOUND");

  const uninitialized = await runMiddleware(middleware, {
    authenticatedUser: { _id: USER_ID },
    session: { workspaceContextVersion: 1 },
  });
  assert.equal(uninitialized.status, 409);
  assert.equal(uninitialized.code, "ACTIVE_WORKSPACE_REQUIRED");

  const invalidVersion = await runMiddleware(middleware, {
    authenticatedUser: { _id: USER_ID },
    session: { workspaceContextVersion: 99, activeWorkspaceId: ORG_ID, activeOrganizationId: ORG_ID },
  });
  assert.equal(invalidVersion.status, 409);
  assert.equal(invalidVersion.code, "WORKSPACE_CONTEXT_INVALID");
});

test("legacy session upgrades to workspace-aware context when provisioning is available", async () => {
  const harness = makeWorkspaceContextHarness();
  const middleware = requireOrganizationMembership(harness);
  let savedCount = 0;
  const session = { userId: USER_ID, save(cb) { savedCount += 1; cb(null); } };
  const req = { authenticatedUser: { _id: USER_ID }, session };

  const error = await runMiddleware(middleware, req);
  assert.equal(error, undefined);
  assert.equal(savedCount, 1);
  assert.equal(session.workspaceContextVersion, 1);
  assert.equal(session.activeWorkspaceId, ORG_ID);
  assert.equal(session.activeOrganizationId, ORG_ID);
  assert.equal(String(req.organization._id), ORG_ID);
  assert.equal(req.organizationMembership.role, "OPERATIONS");
});

test("legacy session retains backward-compatible behavior when production provisioning is disabled", async () => {
  const harness = makeWorkspaceContextHarness({ nodeEnv: "production", provisioningEnabled: false });
  const middleware = requireOrganizationMembership(harness);
  let savedCount = 0;
  const session = { userId: USER_ID, save(cb) { savedCount += 1; cb(null); } };
  const req = { authenticatedUser: { _id: USER_ID }, session };

  const error = await runMiddleware(middleware, req);
  assert.equal(error, undefined);
  assert.equal(savedCount, 1);
  assert.equal("workspaceContextVersion" in session, false);
  assert.equal(session.activeOrganizationId, ORG_ID);
  assert.equal(String(req.organization._id), ORG_ID);
  assert.equal(req.organizationMembership.role, "OPERATIONS");
});

test("createApp organization routes enforce Workspace context, role permissions, and cross-organization isolation", async () => {
  const harness = makeWorkspaceContextHarness({
    organizations: [
      { _id: new mongoose.Types.ObjectId(ORG_ID), name: "Org One", status: "ACTIVE" },
      { _id: new mongoose.Types.ObjectId(ORG_ID_2), name: "Org Two", status: "ACTIVE" },
    ],
    memberships: [
      { user: new mongoose.Types.ObjectId(USER_ID), organization: new mongoose.Types.ObjectId(ORG_ID), role: "STAFF", status: "ACTIVE" },
      { user: new mongoose.Types.ObjectId(USER_ID), organization: new mongoose.Types.ObjectId(ORG_ID_2), role: "ORG_ADMIN", status: "ACTIVE" },
    ],
    workspaces: [
      { _id: new mongoose.Types.ObjectId(PERSONAL_ID), type: "PERSONAL", status: "ACTIVE", ownerUserId: new mongoose.Types.ObjectId(USER_ID), organizationId: null },
      { _id: new mongoose.Types.ObjectId(ORG_ID), type: "ORGANIZATION", status: "ACTIVE", ownerUserId: null, organizationId: new mongoose.Types.ObjectId(ORG_ID) },
    ],
  });

  const seenOrgFilters = [];
  const fakeListModel = () => ({
    find(filter) {
      seenOrgFilters.push(String(filter.organization));
      return { sort() { return this; }, skip() { return this; }, limit() { return Promise.resolve([]); } };
    },
    async countDocuments(filter) {
      seenOrgFilters.push(String(filter.organization));
      return 0;
    },
  });

  let activeSession = { userId: USER_ID, workspaceContextVersion: 1, activeWorkspaceId: PERSONAL_ID, save(cb) { cb(null); } };
  const wrapper = express();
  wrapper.use((req, _res, next) => {
    req.session = activeSession;
    next();
  });
  wrapper.use(createApp({
    config: {
      nodeEnv: "test",
      corsOrigin: "http://localhost:3000",
      frontendUrl: "http://localhost:3000",
      oauthConfigured: false,
      workspaceProvisioningEnabled: true,
      workspaceIndexesReady: true,
    },
    userModel: harness.userModel,
    organizationModel: harness.organizationModel,
    membershipModel: harness.membershipModel,
    workspaceModel: harness.workspaceModel,
    professionalModel: fakeListModel(),
    licenseModel: fakeListModel(),
    certificateModel: fakeListModel(),
    courseModel: fakeListModel(),
    courseAssignmentModel: fakeListModel(),
  }));

  const server = wrapper.listen(0);
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    // Personal Workspace is denied on organization-only routes (team & invitations)
    for (const path of ["/api/memberships", "/api/invitations"]) {
      const res = await fetch(`${baseUrl}${path}`);
      assert.equal(res.status, 403);
      assert.equal((await res.json()).code, "ORGANIZATION_WORKSPACE_REQUIRED");
    }

    // Active Organization Workspace scopes queries to ORG_ID and enforces STAFF read-only role
    activeSession = { userId: USER_ID, workspaceContextVersion: 1, activeWorkspaceId: ORG_ID, activeOrganizationId: ORG_ID, save(cb) { cb(null); } };
    const pros = await fetch(`${baseUrl}/api/professionals`);
    assert.equal(pros.status, 200);
    assert.equal(seenOrgFilters.every((id) => id === ORG_ID), true);
    assert.equal(seenOrgFilters.includes(ORG_ID_2), false);

    const writeDenied = await fetch(`${baseUrl}/api/professionals`, {
      method: "POST",
      headers: { Origin: "http://localhost:3000", "Content-Type": "application/json" },
      body: JSON.stringify({ firstName: "Ada", lastName: "Lovelace" }),
    });
    assert.equal(writeDenied.status, 403);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
