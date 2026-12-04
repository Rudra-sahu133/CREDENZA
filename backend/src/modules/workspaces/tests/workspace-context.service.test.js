import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {
  applyWorkspaceContextToSession,
  createWorkspaceContextService,
  createWorkspaceProvisioningReadiness,
  getWorkspaceSessionState,
  saveWorkspaceContext,
  WORKSPACE_CONTEXT_VERSION,
} from "../services/workspace-context.service.js";

const USER_ID = new mongoose.Types.ObjectId("507f1f77bcf86cd799439011");
const ORG_ID = new mongoose.Types.ObjectId("507f1f77bcf86cd799439012");
const PERSONAL_ID = new mongoose.Types.ObjectId("507f1f77bcf86cd799439013");

function fixture({ membership = { user: USER_ID, organization: ORG_ID, role: "OPERATIONS", status: "ACTIVE" }, organization = { _id: ORG_ID, status: "ACTIVE" }, personal = null, orgWorkspace = null, otherWorkspace = null, onEnsureOrg = async () => {}, onEnsurePersonal = async () => {}, provisioningReadiness = null } = {}) {
  const calls = [];
  let currentOrganizationWorkspace = orgWorkspace;
  let currentPersonalWorkspace = personal;
  const workspaceModel = {
    async findOne(query) {
      calls.push(["workspace", query]);
      if (query.type === "PERSONAL") return currentPersonalWorkspace;
      if (String(query._id) === String(ORG_ID)) return currentOrganizationWorkspace;
      if (String(query._id) === String(PERSONAL_ID)) return currentPersonalWorkspace;
      if (otherWorkspace && String(query._id) === String(otherWorkspace._id)) return otherWorkspace;
      return null;
    },
  };
  const workspaceProvisioningService = {
    async ensurePersonalWorkspace(userId) {
      calls.push(["ensurePersonal", userId]);
      await onEnsurePersonal();
      currentPersonalWorkspace ??= { _id: PERSONAL_ID, type: "PERSONAL", status: "ACTIVE", ownerUserId: userId, organizationId: null };
      return currentPersonalWorkspace;
    },
    async ensureOrganizationWorkspace(organizationId) {
      calls.push(["ensureOrganization", organizationId]);
      await onEnsureOrg();
      currentOrganizationWorkspace ??= { _id: organizationId, type: "ORGANIZATION", status: "ACTIVE", ownerUserId: null, organizationId };
      return currentOrganizationWorkspace;
    },
  };
  const workspaceAccessService = {
    async resolveWorkspaceAccess({ userId, workspaceId }) {
      calls.push(["access", userId, workspaceId]);
      const workspace = String(workspaceId) === String(ORG_ID) ? currentOrganizationWorkspace : currentPersonalWorkspace;
      if (!workspace || workspace.status !== "ACTIVE") throw Object.assign(new Error("Denied"), { status: 404, code: "WORKSPACE_ACCESS_DENIED" });
      if (workspace.type === "PERSONAL" && String(workspace.ownerUserId) !== String(userId)) throw Object.assign(new Error("Denied"), { status: 404, code: "WORKSPACE_ACCESS_DENIED" });
      return workspace.type === "PERSONAL"
        ? { workspace, workspaceRole: "PERSONAL_OWNER", organization: null, membership: null }
        : { workspace, workspaceRole: membership.role, organization, membership };
    },
  };
  const service = createWorkspaceContextService({
    workspaceModel,
    organizationModel: { async findOne(query) { calls.push(["organization", query]); return organization; } },
    membershipModel: { async findOne(query) { calls.push(["membership", query]); return membership; } },
    workspaceProvisioningService,
    workspaceAccessService,
    provisioningReadiness: provisioningReadiness ?? { assertReady() { calls.push(["readiness"]); } },
  });
  return { service, calls };
}

test("ensures missing Personal Workspace for authenticated owner and resolves final access", async () => {
  const { service, calls } = fixture();
  const result = await service.ensurePersonalWorkspace(USER_ID);
  assert.equal(result.workspaceRole, "PERSONAL_OWNER");
  assert.deepEqual(result.sessionFields, { workspaceContextVersion: 1, activeWorkspaceId: String(PERSONAL_ID) });
  assert.deepEqual(calls.map(([name]) => name), ["workspace", "readiness", "ensurePersonal", "access"]);
});

test("returns an already ACTIVE Personal Workspace without invoking provisioning or readiness gate", async () => {
  const personal = { _id: PERSONAL_ID, type: "PERSONAL", status: "ACTIVE", ownerUserId: USER_ID, organizationId: null };
  const { service, calls } = fixture({
    personal,
    provisioningReadiness: createWorkspaceProvisioningReadiness({ nodeEnv: "production" }),
  });
  const result = await service.ensurePersonalWorkspace(USER_ID);
  assert.equal(result.workspaceRole, "PERSONAL_OWNER");
  assert.deepEqual(result.sessionFields, { workspaceContextVersion: 1, activeWorkspaceId: String(PERSONAL_ID) });
  assert.deepEqual(calls.map(([name]) => name), ["workspace", "access"]);
});

test("resolves an existing Personal Workspace only through owner access", async () => {
  const personal = { _id: PERSONAL_ID, type: "PERSONAL", status: "ACTIVE", ownerUserId: USER_ID, organizationId: null };
  const { service } = fixture({ personal });
  assert.equal((await service.resolveExistingPersonalWorkspace(USER_ID)).workspaceRole, "PERSONAL_OWNER");
  await assert.rejects(service.resolveExistingWorkspace(new mongoose.Types.ObjectId("507f1f77bcf86cd799439014"), PERSONAL_ID), { code: "WORKSPACE_ACCESS_DENIED" });
});

test("validates active Organization and Membership before provisioning, then resolves access", async () => {
  const { service, calls } = fixture();
  const result = await service.ensureOrganizationWorkspace(USER_ID, ORG_ID);
  assert.equal(result.workspaceRole, "OPERATIONS");
  assert.deepEqual(result.sessionFields, { workspaceContextVersion: 1, activeWorkspaceId: String(ORG_ID), activeOrganizationId: String(ORG_ID) });
  assert.deepEqual(calls.map(([name]) => name), ["organization", "membership", "workspace", "workspace", "readiness", "ensureOrganization", "access"]);
});

test("does not provision Organization Workspace without active Organization and Membership", async () => {
  for (const overrides of [
    { organization: { _id: ORG_ID, status: "INACTIVE" } },
    { membership: { user: USER_ID, organization: ORG_ID, role: "STAFF", status: "INACTIVE" } },
  ]) {
    const { service, calls } = fixture(overrides);
    await assert.rejects(service.ensureOrganizationWorkspace(USER_ID, ORG_ID), { code: "ORGANIZATION_ACCESS_DENIED" });
    assert.equal(calls.some(([name]) => name === "ensureOrganization"), false);
  }
});

test("resolving an Organization Workspace does not provision a missing record", async () => {
  const { service, calls } = fixture();
  await assert.rejects(service.resolveExistingOrganizationWorkspace(USER_ID, ORG_ID), { code: "WORKSPACE_NOT_PROVISIONED" });
  assert.equal(calls.some(([name]) => name === "ensureOrganization"), false);
});

test("existing Organization Workspace is denied when its Organization is inactive or Membership is inactive", async () => {
  const orgWorkspace = { _id: ORG_ID, type: "ORGANIZATION", status: "ACTIVE", ownerUserId: null, organizationId: ORG_ID };
  for (const overrides of [
    { organization: { _id: ORG_ID, status: "INACTIVE" } },
    { membership: { user: USER_ID, organization: ORG_ID, role: "OPERATIONS", status: "INACTIVE" } },
  ]) {
    const { service, calls } = fixture({ orgWorkspace, ...overrides });
    await assert.rejects(service.resolveExistingOrganizationWorkspace(USER_ID, ORG_ID), { code: "ORGANIZATION_ACCESS_DENIED" });
    assert.equal(calls.some(([name]) => name === "access"), false);
  }
});

test("unsupported Workspace types fail closed before final access resolution", async () => {
  const unsupportedId = new mongoose.Types.ObjectId("507f1f77bcf86cd799439015");
  const { service, calls } = fixture({
    otherWorkspace: { _id: unsupportedId, type: "MALFORMED", status: "ACTIVE" },
  });
  await assert.rejects(service.resolveExistingWorkspace(USER_ID, unsupportedId), { status: 404, code: "WORKSPACE_ACCESS_DENIED" });
  assert.equal(calls.some(([name]) => name === "access"), false);
});

test("Organization Workspace identity mismatch is rejected before final access resolution", async () => {
  const otherOrganizationId = new mongoose.Types.ObjectId("507f1f77bcf86cd799439016");
  const mismatched = { _id: ORG_ID, type: "ORGANIZATION", status: "ACTIVE", ownerUserId: null, organizationId: otherOrganizationId };
  const { service, calls } = fixture({ orgWorkspace: mismatched });
  await assert.rejects(service.resolveExistingOrganizationWorkspace(USER_ID, ORG_ID), { status: 404, code: "WORKSPACE_ACCESS_DENIED" });
  assert.equal(calls.some(([name]) => name === "access"), false);
});

test("newly provisioned Organization Workspace mapping is checked before final access resolution", async () => {
  const otherOrganizationId = new mongoose.Types.ObjectId("507f1f77bcf86cd799439016");
  const mismatched = { _id: ORG_ID, type: "ORGANIZATION", status: "ACTIVE", ownerUserId: null, organizationId: otherOrganizationId };
  const { service, calls } = fixture({ orgWorkspace: mismatched });
  await assert.rejects(service.ensureOrganizationWorkspace(USER_ID, ORG_ID), { code: "WORKSPACE_ACCESS_DENIED" });
  assert.equal(calls.some(([name]) => name === "access"), false);
});

test("authorization or provisioning failure occurs before session mutation", async () => {
  const session = { activeOrganizationId: String(ORG_ID) };
  const { service } = fixture({ membership: null });
  await assert.rejects(service.ensureOrganizationWorkspace(USER_ID, ORG_ID));
  assert.deepEqual(session, { activeOrganizationId: String(ORG_ID) });

  const failed = fixture({ onEnsurePersonal: async () => { throw new Error("provisioning failed"); } });
  await assert.rejects(failed.service.ensurePersonalWorkspace(USER_ID), { message: "provisioning failed" });
  assert.equal(failed.calls.some(([name]) => name === "access"), false);
  assert.deepEqual(session, { activeOrganizationId: String(ORG_ID) });
});

test("prepares Personal and Organization session fields consistently", () => {
  const session = { activeOrganizationId: String(ORG_ID), workspaceContextVersion: 999 };
  const personal = { workspace: { _id: PERSONAL_ID, type: "PERSONAL" } };
  const fields = applyWorkspaceContextToSession(session, personal);
  assert.deepEqual(fields, { workspaceContextVersion: WORKSPACE_CONTEXT_VERSION, activeWorkspaceId: String(PERSONAL_ID) });
  assert.equal(session.activeOrganizationId, undefined);
  assert.equal(session.workspaceContextVersion, WORKSPACE_CONTEXT_VERSION);

  const organization = { workspace: { _id: ORG_ID, type: "ORGANIZATION" }, organization: { _id: ORG_ID } };
  applyWorkspaceContextToSession(session, organization);
  assert.equal(session.activeWorkspaceId, String(ORG_ID));
  assert.equal(session.activeOrganizationId, String(ORG_ID));
});

test("session save failure rejects instead of reporting success", async () => {
  const session = { activeOrganizationId: String(ORG_ID), save(callback) { callback(new Error("store unavailable")); } };
  await assert.rejects(saveWorkspaceContext(session, { workspace: { _id: PERSONAL_ID, type: "PERSONAL" } }), { status: 503, code: "WORKSPACE_SESSION_SAVE_FAILED" });
  assert.deepEqual(session, { activeOrganizationId: String(ORG_ID), save: session.save });
});

test("synchronous session save failure rejects and restores prior in-memory context", async () => {
  const session = {
    workspaceContextVersion: 1,
    activeWorkspaceId: String(ORG_ID),
    activeOrganizationId: String(ORG_ID),
    save() { throw new Error("synchronous store failure"); },
  };
  await assert.rejects(saveWorkspaceContext(session, { workspace: { _id: PERSONAL_ID, type: "PERSONAL" } }), { status: 503, code: "WORKSPACE_SESSION_SAVE_FAILED" });
  assert.equal(session.workspaceContextVersion, 1);
  assert.equal(session.activeWorkspaceId, String(ORG_ID));
  assert.equal(session.activeOrganizationId, String(ORG_ID));
});

test("context application errors are returned as rejected Promises and restore session fields", async () => {
  const session = { activeOrganizationId: String(ORG_ID), save() { assert.fail("save must not be called"); } };
  await assert.rejects(saveWorkspaceContext(session, { workspace: { _id: PERSONAL_ID, type: "UNKNOWN" } }), TypeError);
  assert.deepEqual(session, { activeOrganizationId: String(ORG_ID), save: session.save });
});

test("distinguishes legacy, initialized, uninitialized, and invalid workspace sessions", () => {
  assert.equal(getWorkspaceSessionState({ activeOrganizationId: "legacy-org" }).kind, "LEGACY");
  assert.equal(getWorkspaceSessionState({}).kind, "LEGACY");
  assert.equal(getWorkspaceSessionState({ workspaceContextVersion: 1, activeWorkspaceId: "ws" }).kind, "WORKSPACE_AWARE_ACTIVE");
  assert.equal(getWorkspaceSessionState({ workspaceContextVersion: 1 }).kind, "WORKSPACE_AWARE_UNINITIALIZED");
  assert.equal(getWorkspaceSessionState({ workspaceContextVersion: 99, activeWorkspaceId: "ws" }).kind, "INVALID");
  assert.equal(getWorkspaceSessionState({ workspaceContextVersion: null }).kind, "INVALID");
  assert.equal(getWorkspaceSessionState({ workspaceContextVersion: undefined }).kind, "INVALID");
  assert.equal(getWorkspaceSessionState({ workspaceContextVersion: "1" }).kind, "INVALID");
  assert.equal(getWorkspaceSessionState(Object.create({ workspaceContextVersion: 1 })).kind, "INVALID");
});

test("production readiness fails closed unless both explicit settings are true", () => {
  assert.throws(() => createWorkspaceProvisioningReadiness({ nodeEnv: "production" }).assertReady(), { code: "WORKSPACE_PROVISIONING_DISABLED" });
  assert.throws(() => createWorkspaceProvisioningReadiness({ nodeEnv: "production", workspaceProvisioningEnabled: true }).assertReady(), { code: "WORKSPACE_PROVISIONING_DISABLED" });
  assert.doesNotThrow(() => createWorkspaceProvisioningReadiness({ nodeEnv: "production", workspaceProvisioningEnabled: true, workspaceIndexesReady: true }).assertReady());
  assert.doesNotThrow(() => createWorkspaceProvisioningReadiness({ nodeEnv: "test" }).assertReady());
});

test("readiness gate blocks provisioning before any provisioning service call", async () => {
  const { service, calls } = fixture({
    provisioningReadiness: createWorkspaceProvisioningReadiness({ nodeEnv: "production" }),
  });
  await assert.rejects(service.ensureOrganizationWorkspace(USER_ID, ORG_ID), { code: "WORKSPACE_PROVISIONING_DISABLED" });
  assert.equal(calls.some(([name]) => name === "ensureOrganization"), false);
});

test("client-like values cannot set the marker through context resolution", async () => {
  const personal = { _id: PERSONAL_ID, type: "PERSONAL", status: "ACTIVE", ownerUserId: USER_ID, organizationId: null };
  const { service } = fixture({ personal });
  const result = await service.ensurePersonalWorkspace(USER_ID, { workspaceContextVersion: 99, role: "ORG_ADMIN" });
  assert.equal(result.sessionFields.workspaceContextVersion, WORKSPACE_CONTEXT_VERSION);
  assert.equal(result.sessionFields.role, undefined);
});
