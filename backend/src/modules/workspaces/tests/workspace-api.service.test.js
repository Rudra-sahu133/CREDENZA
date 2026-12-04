import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { createWorkspaceApiService } from "../services/workspace-api.service.js";

const USER_ID = new mongoose.Types.ObjectId("507f1f77bcf86cd799439011");
const ORG_ID = new mongoose.Types.ObjectId("507f1f77bcf86cd799439012");
const INACTIVE_ORG_ID = new mongoose.Types.ObjectId("507f1f77bcf86cd799439013");
const PERSONAL_ID = new mongoose.Types.ObjectId("507f1f77bcf86cd799439014");

function same(a, b) { return String(a) === String(b); }
function matches(record, query) {
  return Object.entries(query).every(([key, expected]) => {
    if (key === "$or") return expected.some((part) => matches(record, part));
    if (expected && typeof expected === "object" && "$in" in expected) return expected.$in.some((item) => same(record[key], item));
    if (expected && typeof expected === "object" && !(expected instanceof mongoose.Types.ObjectId)) return false;
    return same(record[key], expected);
  });
}

function makeContextService(overrides = {}, existingWorkspaces = []) {
  const calls = [];
  const context = (workspace, organization = null, membership = null) => ({
    workspace,
    organization,
    membership,
    workspaceRole: workspace.type === "PERSONAL" ? "PERSONAL_OWNER" : membership?.role,
    sessionFields: {
      workspaceContextVersion: 1,
      activeWorkspaceId: String(workspace._id),
      ...(organization ? { activeOrganizationId: String(organization._id) } : {}),
    },
  });
  const service = {
    isProvisioningAvailable() { return overrides.provisioningAvailable ?? true; },
    async resolveExistingWorkspace(userId, workspaceId) {
      calls.push(["resolve", String(userId), String(workspaceId)]);
      if (overrides.resolve) return overrides.resolve;
      const workspace = existingWorkspaces.find((record) => same(record._id, workspaceId));
      if (!workspace) throw Object.assign(new Error("Missing"), { code: "WORKSPACE_NOT_FOUND", status: 404 });
      if (workspace.type === "PERSONAL") return context(workspace);
      return context(workspace, { _id: workspace.organizationId, name: "Example Org", status: "ACTIVE" }, { role: "OPERATIONS", status: "ACTIVE" });
    },
    async resolveExistingPersonalWorkspace(userId) { calls.push(["resolvePersonal", String(userId)]); return context({ _id: PERSONAL_ID, type: "PERSONAL", status: "ACTIVE", ownerUserId: userId }); },
    async ensurePersonalWorkspace(userId) { calls.push(["ensurePersonal", String(userId)]); return overrides.personalContext ?? context({ _id: PERSONAL_ID, type: "PERSONAL", status: "ACTIVE", ownerUserId: userId }); },
    async ensureOrganizationWorkspace(userId, organizationId) {
      calls.push(["ensureOrganization", String(userId), String(organizationId)]);
      return overrides.organizationContext ?? context(
        { _id: organizationId, type: "ORGANIZATION", status: "ACTIVE", organizationId },
        { _id: organizationId, name: "Example Org", status: "ACTIVE" },
        { user: userId, organization: organizationId, role: "OPERATIONS", status: "ACTIVE" },
      );
    },
    ...overrides.methods,
  };
  return { service, calls };
}

function setup({
  personal = null,
  memberships = [{ user: USER_ID, organization: ORG_ID, role: "OPERATIONS", status: "ACTIVE" }],
  organizations = [{ _id: ORG_ID, name: "Example Org", status: "ACTIVE" }],
  workspaces = [],
  contextOverrides = {},
} = {}) {
  const { service: workspaceContextService, calls: contextCalls } = makeContextService(contextOverrides, [personal, ...workspaces].filter(Boolean));
  const workspaceModel = {
    async findOne(query) { return [personal, ...workspaces].filter(Boolean).find((record) => matches(record, query)) ?? null; },
    async find(query) { return workspaces.filter((record) => matches(record, query)); },
  };
  const membershipModel = {
    async find(query) { return memberships.filter((record) => matches(record, query)); },
  };
  const organizationModel = {
    async find(query) { return organizations.filter((record) => matches(record, query)); },
  };
  return {
    service: createWorkspaceApiService({ workspaceModel, organizationModel, membershipModel, workspaceContextService }),
    contextCalls,
  };
}

test("workspace list returns Personal, accessible active organizations, and explicit missing Workspace state", async () => {
  const inactiveMembershipOrgId = new mongoose.Types.ObjectId("507f1f77bcf86cd799439015");
  const { service } = setup({
    memberships: [
      { user: USER_ID, organization: ORG_ID, role: "OPERATIONS", status: "ACTIVE" },
      { user: USER_ID, organization: INACTIVE_ORG_ID, role: "STAFF", status: "ACTIVE" },
      { user: USER_ID, organization: inactiveMembershipOrgId, role: "ORG_ADMIN", status: "INACTIVE" },
    ],
    organizations: [
      { _id: ORG_ID, name: "Example Org", status: "ACTIVE" },
      { _id: INACTIVE_ORG_ID, name: "Closed Org", status: "INACTIVE" },
      { _id: inactiveMembershipOrgId, name: "No Membership Org", status: "ACTIVE" },
    ],
  });
  const result = await service.listAccessibleWorkspaces(USER_ID, {});
  assert.equal(result.workspaces.length, 2);
  assert.equal(result.workspaces[0].type, "PERSONAL");
  assert.equal(result.workspaces[0].workspaceExists, false);
  assert.equal(result.workspaces[0].workspaceId, null);
  assert.equal(result.workspaces[0].availability, "PROVISIONABLE");
  assert.equal(result.workspaces[1].targetWorkspaceId, String(ORG_ID));
  assert.equal(result.workspaces[1].workspaceExists, false);
  assert.equal(result.workspaces[1].status, "NOT_PROVISIONED");
  assert.equal(result.workspaces[1].contextRole, "OPERATIONS");
});

test("workspace list exposes provisioning disabled instead of implying missing records can be created", async () => {
  const { service } = setup({ contextOverrides: { provisioningAvailable: false } });
  const result = await service.listAccessibleWorkspaces(USER_ID, {});
  assert.equal(result.workspaces.find((item) => item.type === "PERSONAL").availability, "PROVISIONING_DISABLED");
  assert.equal(result.workspaces.find((item) => item.type === "ORGANIZATION").availability, "PROVISIONING_DISABLED");
});

test("workspace list identifies existing workspaces and marks a validated active context", async () => {
  const personal = { _id: PERSONAL_ID, type: "PERSONAL", status: "ACTIVE", ownerUserId: USER_ID };
  const organizationWorkspace = { _id: ORG_ID, type: "ORGANIZATION", status: "ACTIVE", organizationId: ORG_ID, ownerUserId: null };
  const context = {
    workspace: organizationWorkspace,
    organization: { _id: ORG_ID, name: "Example Org", status: "ACTIVE" },
    membership: { role: "OPERATIONS", status: "ACTIVE" },
    workspaceRole: "OPERATIONS",
    sessionFields: { workspaceContextVersion: 1, activeWorkspaceId: String(ORG_ID), activeOrganizationId: String(ORG_ID) },
  };
  const { service } = setup({
    personal,
    workspaces: [organizationWorkspace],
    contextOverrides: { resolve: context },
  });
  const result = await service.listAccessibleWorkspaces(USER_ID, {
    workspaceContextVersion: 1,
    activeWorkspaceId: String(ORG_ID),
    activeOrganizationId: String(ORG_ID),
  });
  assert.equal(result.activeWorkspaceId, String(ORG_ID));
  assert.equal(result.workspaces[0].workspaceExists, true);
  assert.equal(result.workspaces[1].isCurrent, true);
  assert.equal(result.workspaces[1].availability, "AVAILABLE");
});

test("workspace-aware current context resolves Personal and Organization contexts without fallback", async () => {
  for (const [workspaceId, organizationId, type] of [
    [PERSONAL_ID, null, "PERSONAL"],
    [ORG_ID, ORG_ID, "ORGANIZATION"],
  ]) {
    const context = {
      workspace: { _id: workspaceId, type, status: "ACTIVE" },
      organization: organizationId ? { _id: organizationId } : null,
      membership: organizationId ? { role: "STAFF" } : null,
      sessionFields: {
        workspaceContextVersion: 1,
        activeWorkspaceId: String(workspaceId),
        ...(organizationId ? { activeOrganizationId: String(organizationId) } : {}),
      },
    };
    const { service } = setup({ contextOverrides: { resolve: context } });
    const session = { workspaceContextVersion: 1, activeWorkspaceId: String(workspaceId), ...(organizationId ? { activeOrganizationId: String(organizationId) } : {}) };
    assert.equal((await service.getCurrentWorkspace(USER_ID, session)).workspace.type, type);
  }

  const stale = setup({ contextOverrides: { methods: { async resolveExistingWorkspace() { throw Object.assign(new Error("stale"), { code: "WORKSPACE_ACCESS_DENIED" }); } } } });
  await assert.rejects(stale.service.getCurrentWorkspace(USER_ID, { workspaceContextVersion: 1, activeWorkspaceId: "507f1f77bcf86cd799439099" }), { code: "WORKSPACE_ACCESS_DENIED" });
  assert.equal(stale.contextCalls.some(([name]) => name === "ensurePersonal"), false);
});

test("uninitialized workspace-aware session initializes Personal Workspace and saves it", async () => {
  const { service } = setup();
  const session = { workspaceContextVersion: 1, save(callback) { callback(null); } };
  const result = await service.getCurrentWorkspace(USER_ID, session);
  assert.equal(result.workspace.type, "PERSONAL");
  assert.equal(session.activeWorkspaceId, String(PERSONAL_ID));
  assert.equal(session.activeOrganizationId, undefined);
  assert.equal(session.workspaceContextVersion, 1);
});

test("legacy context preserves active Organization and single-membership selection", async () => {
  const active = setup();
  const activeSession = { activeOrganizationId: String(ORG_ID), save(callback) { callback(null); } };
  assert.equal((await active.service.getCurrentWorkspace(USER_ID, activeSession)).workspace.type, "ORGANIZATION");
  assert.equal(activeSession.activeWorkspaceId, String(ORG_ID));
  assert.equal(activeSession.activeOrganizationId, String(ORG_ID));
  assert.equal(activeSession.workspaceContextVersion, 1);

  const single = setup();
  const singleSession = { save(callback) { callback(null); } };
  assert.equal((await single.service.getCurrentWorkspace(USER_ID, singleSession)).workspace.type, "ORGANIZATION");
  assert.equal(singleSession.activeWorkspaceId, String(ORG_ID));

  const multiple = setup({ memberships: [
    { user: USER_ID, organization: ORG_ID, role: "OPERATIONS", status: "ACTIVE" },
    { user: USER_ID, organization: INACTIVE_ORG_ID, role: "STAFF", status: "ACTIVE" },
  ], organizations: [
    { _id: ORG_ID, name: "Example Org", status: "ACTIVE" },
    { _id: INACTIVE_ORG_ID, name: "Other Org", status: "ACTIVE" },
  ] });
  await assert.rejects(multiple.service.getCurrentWorkspace(USER_ID, { save(callback) { callback(null); } }), { code: "ACTIVE_WORKSPACE_REQUIRED" });
});

test("legacy user with no active organization initializes Personal Workspace", async () => {
  const { service } = setup({ memberships: [], organizations: [] });
  const session = { save(callback) { callback(null); } };
  const context = await service.getCurrentWorkspace(USER_ID, session);
  assert.equal(context.workspace.type, "PERSONAL");
  assert.equal(session.workspaceContextVersion, 1);
});

test("Personal ensure and workspace switching save only final authorized contexts", async () => {
  const { service } = setup();
  const session = { activeOrganizationId: String(ORG_ID), save(callback) { callback(null); } };
  await service.ensurePersonalWorkspace(USER_ID, session);
  assert.equal(session.activeWorkspaceId, String(PERSONAL_ID));
  assert.equal(session.activeOrganizationId, undefined);

  const personalWorkspace = { _id: PERSONAL_ID, type: "PERSONAL", status: "ACTIVE", ownerUserId: USER_ID };
  const switched = setup({ personal: personalWorkspace });
  const switchedSession = { save(callback) { callback(null); } };
  await switched.service.switchWorkspace(USER_ID, String(PERSONAL_ID), switchedSession);
  assert.equal(switchedSession.activeWorkspaceId, String(PERSONAL_ID));

  const orgSwitch = setup();
  const orgSession = { save(callback) { callback(null); } };
  await orgSwitch.service.switchWorkspace(USER_ID, String(ORG_ID), orgSession);
  assert.equal(orgSession.activeWorkspaceId, String(ORG_ID));
  assert.equal(orgSession.activeOrganizationId, String(ORG_ID));
  assert.equal(orgSwitch.contextCalls.some(([name]) => name === "ensureOrganization"), true);
});

test("inaccessible Personal or Organization Workspace cannot be selected or saved", async () => {
  for (const code of ["WORKSPACE_ACCESS_DENIED", "ORGANIZATION_ACCESS_DENIED"]) {
    const { service, contextCalls } = setup({
      contextOverrides: { methods: { async resolveExistingWorkspace() { throw Object.assign(new Error("Denied"), { code, status: 404 }); } } },
    });
    const session = { activeOrganizationId: "legacy-org", save() { assert.fail("unauthorized switch must not save"); } };
    await assert.rejects(service.switchWorkspace(USER_ID, String(PERSONAL_ID), session), { code });
    assert.equal(session.activeOrganizationId, "legacy-org");
    assert.equal(contextCalls.some(([name]) => name === "ensureOrganization"), false);
  }
});

test("session persistence failure is not reported as successful Workspace selection", async () => {
  const { service } = setup();
  const session = { activeOrganizationId: "old", save(callback) { callback(new Error("store failure")); } };
  await assert.rejects(service.ensurePersonalWorkspace(USER_ID, session), { code: "WORKSPACE_SESSION_SAVE_FAILED" });
  assert.equal(session.activeOrganizationId, "old");
  assert.equal(session.activeWorkspaceId, undefined);
});
