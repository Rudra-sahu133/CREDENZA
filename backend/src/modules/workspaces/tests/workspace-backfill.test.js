import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { runWorkspaceMigration } from "../migrations/workspace-backfill.js";

const USER_1 = new mongoose.Types.ObjectId("507f1f77bcf86cd799439011");
const USER_2 = new mongoose.Types.ObjectId("507f1f77bcf86cd799439012");
const ORG_1 = new mongoose.Types.ObjectId("507f1f77bcf86cd799439013");
const PRO_1 = new mongoose.Types.ObjectId("507f1f77bcf86cd799439014");

function makeCollection(initial = []) {
  const rows = [...initial];
  let writes = 0;
  return {
    rows,
    get writes() { return writes; },
    async find(query = {}) {
      if (query.workspace === null && query.organization?.$ne === null) {
        return rows.filter((r) => r.workspace == null && r.organization != null);
      }
      return rows;
    },
    async create(doc) {
      writes += 1;
      rows.push({ ...doc });
      return doc;
    },
    async updateOne(filter, update) {
      writes += 1;
      const target = rows.find((r) => String(r._id) === String(filter._id) && (!filter.status || r.status === filter.status));
      if (!target) return { matchedCount: 0, modifiedCount: 0 };
      Object.assign(target, update.$set);
      return { matchedCount: 1, modifiedCount: 1 };
    },
  };
}

test("dry-run reports planned Workspaces and business backfills without writing data", async () => {
  const userModel = makeCollection([{ _id: USER_1 }, { _id: USER_2 }]);
  const organizationModel = makeCollection([{ _id: ORG_1, status: "ACTIVE" }]);
  const membershipModel = makeCollection([{ _id: new mongoose.Types.ObjectId(), user: USER_1, organization: ORG_1, status: "ACTIVE" }]);
  const workspaceModel = makeCollection([]);
  const professionalModel = makeCollection([{ _id: PRO_1, organization: ORG_1, workspace: null }]);

  const report = await runWorkspaceMigration({
    userModel,
    organizationModel,
    membershipModel,
    workspaceModel,
    businessModels: { professionals: professionalModel },
    dryRun: true,
  });

  assert.equal(report.dryRun, true);
  assert.equal(report.readyToApply, true);
  assert.equal(report.plan.createPersonalWorkspaces.length, 2);
  assert.equal(report.plan.createOrganizationWorkspaces.length, 1);
  assert.equal(report.plan.createOrganizationWorkspaces[0].targetWorkspaceId, String(ORG_1));
  assert.equal(report.plan.backfillBusinessRecords.professionals, 1);
  assert.equal(workspaceModel.writes, 0);
  assert.equal(professionalModel.writes, 0);
});

test("detects mapping conflicts, orphaned memberships, and tenant mismatches as blockers", async () => {
  const userModel = makeCollection([{ _id: USER_1 }]);
  const organizationModel = makeCollection([{ _id: ORG_1, status: "ACTIVE" }]);
  const membershipModel = makeCollection([
    { _id: new mongoose.Types.ObjectId(), user: USER_2, organization: ORG_1, status: "ACTIVE" },
  ]);
  const workspaceModel = makeCollection([
    { _id: ORG_1, type: "PERSONAL", status: "ACTIVE", ownerUserId: USER_1, organizationId: null },
  ]);
  const professionalModel = makeCollection([
    { _id: PRO_1, organization: ORG_1, workspace: USER_2 },
  ]);

  const report = await runWorkspaceMigration({
    userModel,
    organizationModel,
    membershipModel,
    workspaceModel,
    businessModels: { professionals: professionalModel },
    dryRun: true,
  });

  assert.equal(report.readyToApply, false);
  const kinds = new Set(report.blockers.map((b) => b.kind));
  assert.equal(kinds.has("PERSONAL_ID_COLLIDES_WITH_ORGANIZATION"), true);
  assert.equal(kinds.has("ORGANIZATION_WORKSPACE_MAPPING_CONFLICT"), true);
  assert.equal(kinds.has("ORPHANED_MEMBERSHIP"), true);
  assert.equal(kinds.has("BUSINESS_RECORD_TENANT_MISMATCH"), true);

  await assert.rejects(
    runWorkspaceMigration({
      userModel,
      organizationModel,
      membershipModel,
      workspaceModel,
      businessModels: { professionals: professionalModel },
      dryRun: false,
      confirmApply: true,
    }),
    /Cannot apply Workspace migration/,
  );
});

test("apply mode is idempotent when re-run on already-migrated data", async () => {
  const userModel = makeCollection([{ _id: USER_1 }]);
  const organizationModel = makeCollection([{ _id: ORG_1, status: "ACTIVE" }]);
  const membershipModel = makeCollection([{ _id: new mongoose.Types.ObjectId(), user: USER_1, organization: ORG_1, status: "ACTIVE" }]);
  const workspaceModel = makeCollection([]);
  const professionalModel = makeCollection([{ _id: PRO_1, organization: ORG_1, workspace: null }]);

  const first = await runWorkspaceMigration({
    userModel,
    organizationModel,
    membershipModel,
    workspaceModel,
    businessModels: { professionals: professionalModel },
    dryRun: false,
    confirmApply: true,
  });

  assert.equal(first.applied.createdPersonalWorkspaces, 1);
  assert.equal(first.applied.createdOrganizationWorkspaces, 1);
  assert.equal(first.applied.backfilledBusinessRecords.professionals, 1);
  assert.equal(String(professionalModel.rows[0].workspace), String(ORG_1));

  const second = await runWorkspaceMigration({
    userModel,
    organizationModel,
    membershipModel,
    workspaceModel,
    businessModels: { professionals: professionalModel },
    dryRun: false,
    confirmApply: true,
  });

  assert.equal(second.applied.createdPersonalWorkspaces, 0);
  assert.equal(second.applied.createdOrganizationWorkspaces, 0);
  assert.equal(second.applied.backfilledBusinessRecords.professionals, 0);
});
