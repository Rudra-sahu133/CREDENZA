import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { createWorkspaceAccessService } from "../services/workspace-access.service.js";

const OWNER_ID = new mongoose.Types.ObjectId("507f1f77bcf86cd799439011");
const OTHER_USER_ID = new mongoose.Types.ObjectId("507f1f77bcf86cd799439013");
const ORG_ID = new mongoose.Types.ObjectId("507f1f77bcf86cd799439012");
const PERSONAL_ID = new mongoose.Types.ObjectId("507f1f77bcf86cd799439014");

function createAccess(workspace, { organization = { _id: ORG_ID, status: "ACTIVE" }, membership = { user: OWNER_ID, organization: ORG_ID, role: "OPERATIONS", status: "ACTIVE" } } = {}) {
  const calls = { organization: [], membership: [] };
  const service = createWorkspaceAccessService({
    workspaceModel: { async findOne(query) { assert.equal(String(query._id), String(workspace._id)); return workspace; } },
    organizationModel: { async findOne(query) { calls.organization.push(query); return organization; } },
    membershipModel: { async findOne(query) { calls.membership.push(query); return membership; } },
  });
  return { service, calls };
}

test("Personal owner receives explicit PERSONAL_OWNER access", async () => {
  const workspace = { _id: PERSONAL_ID, type: "PERSONAL", status: "ACTIVE", ownerUserId: OWNER_ID, organizationId: null };
  const { service, calls } = createAccess(workspace);
  const result = await service.resolveWorkspaceAccess({ userId: OWNER_ID, workspaceId: PERSONAL_ID });
  assert.equal(result.workspaceRole, "PERSONAL_OWNER");
  assert.equal(result.organization, null);
  assert.equal(result.membership, null);
  assert.equal(calls.organization.length, 0);
  assert.equal(calls.membership.length, 0);
});

test("another user cannot access a Personal Workspace", async () => {
  const workspace = { _id: PERSONAL_ID, type: "PERSONAL", status: "ACTIVE", ownerUserId: OWNER_ID, organizationId: null };
  const { service } = createAccess(workspace);
  await assert.rejects(service.resolveWorkspaceAccess({ userId: OTHER_USER_ID, workspaceId: PERSONAL_ID }), { status: 404, code: "WORKSPACE_ACCESS_DENIED" });
});

test("active Organization Membership resolves the stored role and current Organization", async () => {
  const workspace = { _id: ORG_ID, type: "ORGANIZATION", status: "ACTIVE", ownerUserId: null, organizationId: ORG_ID };
  const membership = { user: OWNER_ID, organization: ORG_ID, role: "STAFF", status: "ACTIVE" };
  const { service, calls } = createAccess(workspace, { membership });
  const result = await service.resolveWorkspaceAccess({ userId: OWNER_ID, workspaceId: ORG_ID, role: "ORG_ADMIN" });
  assert.equal(result.workspaceRole, "STAFF");
  assert.equal(result.membership, membership);
  assert.deepEqual(calls.membership[0], { user: OWNER_ID, organization: ORG_ID, status: "ACTIVE" });
  assert.deepEqual(calls.organization[0], { _id: ORG_ID });
});

test("missing and inactive Organization Memberships are denied", async () => {
  const workspace = { _id: ORG_ID, type: "ORGANIZATION", status: "ACTIVE", ownerUserId: null, organizationId: ORG_ID };
  for (const membership of [null, { user: OWNER_ID, organization: ORG_ID, role: "STAFF", status: "INACTIVE" }]) {
    const { service } = createAccess(workspace, { membership });
    await assert.rejects(service.resolveWorkspaceAccess({ userId: OWNER_ID, workspaceId: ORG_ID }), { status: 404, code: "WORKSPACE_ACCESS_DENIED" });
  }
});

test("inactive Organization and Workspace are denied", async () => {
  const activeWorkspace = { _id: ORG_ID, type: "ORGANIZATION", status: "ACTIVE", ownerUserId: null, organizationId: ORG_ID };
  const inactiveOrganization = createAccess(activeWorkspace, { organization: { _id: ORG_ID, status: "INACTIVE" } });
  await assert.rejects(inactiveOrganization.service.resolveWorkspaceAccess({ userId: OWNER_ID, workspaceId: ORG_ID }), { code: "WORKSPACE_ACCESS_DENIED" });

  const inactiveWorkspace = { ...activeWorkspace, status: "INACTIVE" };
  const workspaceAccess = createAccess(inactiveWorkspace);
  await assert.rejects(workspaceAccess.service.resolveWorkspaceAccess({ userId: OWNER_ID, workspaceId: ORG_ID }), { code: "WORKSPACE_ACCESS_DENIED" });
  assert.equal(workspaceAccess.calls.organization.length, 0);
});

test("PROVISIONING Workspace is denied", async () => {
  const workspace = { _id: PERSONAL_ID, type: "PERSONAL", status: "PROVISIONING", ownerUserId: OWNER_ID, organizationId: null };
  const { service } = createAccess(workspace);
  await assert.rejects(service.resolveWorkspaceAccess({ userId: OWNER_ID, workspaceId: PERSONAL_ID }), { code: "WORKSPACE_ACCESS_DENIED" });
});

test("malformed Personal ownership and inconsistent Organization mapping are denied", async () => {
  const malformedPersonal = { _id: PERSONAL_ID, type: "PERSONAL", status: "ACTIVE", ownerUserId: OWNER_ID, organizationId: ORG_ID };
  await assert.rejects(createAccess(malformedPersonal).service.resolveWorkspaceAccess({ userId: OWNER_ID, workspaceId: PERSONAL_ID }), { code: "WORKSPACE_ACCESS_DENIED" });

  const inconsistentOrganization = { _id: ORG_ID, type: "ORGANIZATION", status: "ACTIVE", ownerUserId: OWNER_ID, organizationId: ORG_ID };
  const { service, calls } = createAccess(inconsistentOrganization);
  await assert.rejects(service.resolveWorkspaceAccess({ userId: OWNER_ID, workspaceId: ORG_ID }), { code: "WORKSPACE_ACCESS_DENIED" });
  assert.equal(calls.organization.length, 0);
});

test("Organization status is queried on every access resolution", async () => {
  const workspace = { _id: ORG_ID, type: "ORGANIZATION", status: "ACTIVE", ownerUserId: null, organizationId: ORG_ID };
  let organizationReads = 0;
  const service = createWorkspaceAccessService({
    workspaceModel: { async findOne() { return workspace; } },
    organizationModel: { async findOne() { organizationReads += 1; return { _id: ORG_ID, status: "ACTIVE" }; } },
    membershipModel: { async findOne() { return { user: OWNER_ID, organization: ORG_ID, role: "ORG_ADMIN", status: "ACTIVE" }; } },
  });
  await service.resolveWorkspaceAccess({ userId: OWNER_ID, workspaceId: ORG_ID });
  await service.resolveWorkspaceAccess({ userId: OWNER_ID, workspaceId: ORG_ID });
  assert.equal(organizationReads, 2);
});

test("invalid IDs are rejected and caller-supplied role is ignored", async () => {
  const personal = { _id: PERSONAL_ID, type: "PERSONAL", status: "ACTIVE", ownerUserId: OWNER_ID, organizationId: null };
  const { service } = createAccess(personal);
  await assert.rejects(service.resolveWorkspaceAccess({ userId: "invalid", workspaceId: PERSONAL_ID }), { status: 400, code: "INVALID_ID" });
  const result = await service.resolveWorkspaceAccess({ userId: OWNER_ID, workspaceId: PERSONAL_ID, role: "ORG_ADMIN" });
  assert.equal(result.workspaceRole, "PERSONAL_OWNER");
});
