import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { createWorkspaceService } from "../services/workspace.service.js";

const USER_ID = new mongoose.Types.ObjectId("507f1f77bcf86cd799439011");
const ORG_ID = new mongoose.Types.ObjectId("507f1f77bcf86cd799439012");

function matches(record, query) {
  if (!record) return false;
  for (const [key, expected] of Object.entries(query)) {
    if (key === "$or") {
      if (!expected.some((condition) => matches(record, condition))) return false;
    } else if (expected && typeof expected === "object" && !(expected instanceof mongoose.Types.ObjectId) && "$exists" in expected) {
      if ((record[key] !== undefined) !== expected.$exists) return false;
    } else if (expected === null) {
      if (record[key] !== null && record[key] !== undefined) return false;
    } else if (String(record[key]) !== String(expected)) return false;
  }
  return true;
}

function createModels(overrides = {}) {
  const users = [{ _id: USER_ID }];
  const organizations = [{ _id: ORG_ID, status: "ACTIVE" }];
  const workspaces = [];
  let orgLookups = 0;

  const workspaceModel = {
    records: workspaces,
    async findOne(query) { return workspaces.find((record) => matches(record, query)) ?? null; },
    async create(data) {
      const duplicate = workspaces.find((record) => String(record._id) === String(data._id)
        || (record.type === "PERSONAL" && data.type === "PERSONAL" && String(record.ownerUserId) === String(data.ownerUserId))
        || (record.type === "ORGANIZATION" && data.type === "ORGANIZATION" && String(record.organizationId) === String(data.organizationId)));
      if (duplicate) {
        const field = String(duplicate._id) === String(data._id) ? "_id" : data.type === "PERSONAL" ? "ownerUserId" : "organizationId";
        throw Object.assign(new Error("duplicate"), { code: 11000, keyPattern: { [field]: 1 } });
      }
      const record = { ...data, createdAt: new Date(), updatedAt: new Date() };
      workspaces.push(record);
      return record;
    },
    async updateOne(query, update) {
      const record = workspaces.find((candidate) => matches(candidate, query));
      if (!record) return { matchedCount: 0 };
      Object.assign(record, update.$set);
      return { matchedCount: 1 };
    },
    ...overrides.workspaceModel,
  };
  const userModel = {
    async findOne(query) { return users.find((user) => matches(user, query)) ?? null; },
    ...overrides.userModel,
  };
  const organizationModel = {
    async findOne(query) { orgLookups += 1; return organizations.find((organization) => matches(organization, query)) ?? null; },
    organizations,
    get orgLookups() { return orgLookups; },
    ...overrides.organizationModel,
  };
  return { workspaceModel, userModel, organizationModel, users, organizations, workspaces };
}

test("Personal Workspace creation is idempotent", async () => {
  const models = createModels();
  const service = createWorkspaceService(models);
  const first = await service.ensurePersonalWorkspace(USER_ID);
  const second = await service.ensurePersonalWorkspace(USER_ID);
  assert.equal(first.status, "ACTIVE");
  assert.equal(first.type, "PERSONAL");
  assert.equal(String(first.ownerUserId), String(USER_ID));
  assert.equal(models.workspaces.length, 1);
  assert.equal(String(first._id), String(second._id));
});

test("Personal Workspace validates the User ID and User reference", async () => {
  const service = createWorkspaceService(createModels({ userModel: { async findOne() { return null; } } }));
  await assert.rejects(service.ensurePersonalWorkspace("not-an-id"), { status: 400, code: "INVALID_ID" });
  await assert.rejects(service.ensurePersonalWorkspace(USER_ID), { status: 404, code: "USER_NOT_FOUND" });
});

test("inactive Personal Workspace is rejected and never reactivated", async () => {
  const models = createModels();
  models.workspaces.push({ _id: new mongoose.Types.ObjectId(), type: "PERSONAL", status: "INACTIVE", ownerUserId: USER_ID, organizationId: null });
  const service = createWorkspaceService(models);
  await assert.rejects(service.ensurePersonalWorkspace(USER_ID), { status: 409, code: "PERSONAL_WORKSPACE_INACTIVE" });
  assert.equal(models.workspaces[0].status, "INACTIVE");
});

test("valid Personal PROVISIONING Workspace is conditionally activated", async () => {
  const models = createModels();
  const record = { _id: new mongoose.Types.ObjectId(), type: "PERSONAL", status: "PROVISIONING", ownerUserId: USER_ID, organizationId: null };
  models.workspaces.push(record);
  const originalUpdate = models.workspaceModel.updateOne.bind(models.workspaceModel);
  let activationFilter;
  models.workspaceModel.updateOne = async (filter, update) => {
    activationFilter = filter;
    return originalUpdate(filter, update);
  };
  const workspace = await createWorkspaceService(models).ensurePersonalWorkspace(USER_ID);
  assert.equal(workspace.status, "ACTIVE");
  assert.equal(String(activationFilter._id), String(record._id));
  assert.equal(activationFilter.type, "PERSONAL");
  assert.equal(String(activationFilter.ownerUserId), String(USER_ID));
  assert.equal(activationFilter.status, "PROVISIONING");
});

test("malformed Personal PROVISIONING Workspace is rejected without activation", async () => {
  const models = createModels();
  models.workspaces.push({ _id: new mongoose.Types.ObjectId(), type: "PERSONAL", status: "PROVISIONING", ownerUserId: USER_ID, organizationId: ORG_ID });
  await assert.rejects(createWorkspaceService(models).ensurePersonalWorkspace(USER_ID), { status: 409, code: "WORKSPACE_CONFLICT" });
  assert.equal(models.workspaces[0].status, "PROVISIONING");
});

test("duplicate Personal owner race reloads and validates the winner", async () => {
  const models = createModels({
    workspaceModel: {
      async create() {
        const winner = { _id: new mongoose.Types.ObjectId(), type: "PERSONAL", status: "PROVISIONING", ownerUserId: USER_ID, organizationId: null };
        models.workspaces.push(winner);
        throw Object.assign(new Error("duplicate"), { code: 11000, keyPattern: { ownerUserId: 1 } });
      },
    },
  });
  const result = await createWorkspaceService(models).ensurePersonalWorkspace(USER_ID);
  assert.equal(result.status, "ACTIVE");
  assert.equal(models.workspaces.length, 1);
});

test("duplicate owner race rejects a malformed winner", async () => {
  const models = createModels({
    workspaceModel: {
      async create() {
        models.workspaces.push({ _id: new mongoose.Types.ObjectId(), type: "ORGANIZATION", status: "ACTIVE", ownerUserId: USER_ID, organizationId: ORG_ID });
        throw Object.assign(new Error("duplicate"), { code: 11000, keyPattern: { ownerUserId: 1 } });
      },
    },
  });
  await assert.rejects(createWorkspaceService(models).ensurePersonalWorkspace(USER_ID), { status: 409, code: "WORKSPACE_CONFLICT" });
});

test("generated Workspace _id collision retries with a new candidate", async () => {
  let attempts = 0;
  const models = createModels({
    workspaceModel: {
      async create(data) {
        attempts += 1;
        if (attempts === 1) throw Object.assign(new Error("duplicate"), { code: 11000, keyPattern: { _id: 1 } });
        const record = { ...data };
        models.workspaces.push(record);
        return record;
      },
    },
  });
  const result = await createWorkspaceService(models).ensurePersonalWorkspace(USER_ID);
  assert.equal(result.status, "ACTIVE");
  assert.equal(attempts, 2);
});

test("Personal Workspace candidate colliding with an existing Organization Workspace retries without changing it", async () => {
  const models = createModels();
  const originalOrganizationFindOne = models.organizationModel.findOne.bind(models.organizationModel);
  const candidates = [];
  let existingOrganizationWorkspace;
  let before;
  models.organizationModel.findOne = async (query) => {
    if (query._id && String(query._id) !== String(ORG_ID)) {
      candidates.push(query._id);
      if (candidates.length === 1) {
        const organization = { _id: query._id, status: "ACTIVE" };
        models.organizations.push(organization);
        existingOrganizationWorkspace = {
          _id: query._id,
          organizationId: query._id,
          type: "ORGANIZATION",
          ownerUserId: null,
          status: "ACTIVE",
        };
        models.workspaces.push(existingOrganizationWorkspace);
        before = { ...existingOrganizationWorkspace };
        return organization;
      }
    }
    return originalOrganizationFindOne(query);
  };
  const personal = await createWorkspaceService(models).ensurePersonalWorkspace(USER_ID);
  assert.equal(candidates.length, 2);
  assert.notEqual(String(candidates[0]), String(candidates[1]));
  assert.equal(String(candidates[0]), String(existingOrganizationWorkspace._id));
  assert.equal(String(personal._id), String(candidates[1]));
  assert.deepEqual(existingOrganizationWorkspace, before);
  assert.equal(models.workspaces.length, 2);
});

test("generated Workspace _id collision retries are bounded", async () => {
  let attempts = 0;
  const models = createModels({ workspaceModel: { async create() {
    attempts += 1;
    throw Object.assign(new Error("duplicate"), { code: 11000, keyPattern: { _id: 1 } });
  } } });
  await assert.rejects(createWorkspaceService(models).ensurePersonalWorkspace(USER_ID), { status: 409, code: "WORKSPACE_CONFLICT" });
  assert.equal(attempts, 3);
});

test("Personal activation failure preserves PROVISIONING record for retry", async () => {
  const models = createModels({ workspaceModel: { async updateOne() { throw new Error("database unavailable"); } } });
  await assert.rejects(createWorkspaceService(models).ensurePersonalWorkspace(USER_ID), { status: 503, code: "WORKSPACE_PROVISIONING" });
  assert.equal(models.workspaces.length, 1);
  assert.equal(models.workspaces[0].status, "PROVISIONING");
});

test("Organization Workspace maps its ID to the existing Organization and checks both lookups", async () => {
  const models = createModels();
  const workspace = await createWorkspaceService(models).ensureOrganizationWorkspace(ORG_ID);
  assert.equal(String(workspace._id), String(ORG_ID));
  assert.equal(String(workspace.organizationId), String(ORG_ID));
  assert.equal(workspace.type, "ORGANIZATION");
  assert.equal(workspace.status, "ACTIVE");
  assert.equal(models.workspaceModel.records.length, 1);
  assert.equal(models.organizationModel.orgLookups, 3); // initial lookup and recheck around activation
});

test("Organization Workspace looks up by both _id and organizationId when existing", async () => {
  const models = createModels();
  models.workspaces.push({ _id: ORG_ID, organizationId: ORG_ID, type: "ORGANIZATION", ownerUserId: null, status: "ACTIVE" });
  const originalFindOne = models.workspaceModel.findOne.bind(models.workspaceModel);
  const calls = [];
  models.workspaceModel.findOne = async (query) => { calls.push(Object.keys(query)[0]); return originalFindOne(query); };
  await createWorkspaceService(models).ensureOrganizationWorkspace(ORG_ID);
  assert.ok(calls.includes("_id"));
  assert.ok(calls.includes("organizationId"));
});

test("already ACTIVE Organization Workspace rechecks current Organization status", async () => {
  let reads = 0;
  const models = createModels({ organizationModel: {
    async findOne() {
      reads += 1;
      return { _id: ORG_ID, status: reads === 1 ? "ACTIVE" : "INACTIVE" };
    },
  } });
  const existing = { _id: ORG_ID, organizationId: ORG_ID, type: "ORGANIZATION", ownerUserId: null, status: "ACTIVE" };
  models.workspaces.push(existing);
  await assert.rejects(createWorkspaceService(models).ensureOrganizationWorkspace(ORG_ID), {
    status: 409,
    code: "ORGANIZATION_NOT_ACTIVE",
  });
  assert.equal(reads, 2);
  assert.equal(existing.status, "ACTIVE");
});

test("Organization mapping conflict detected through either lookup prevents creation", async () => {
  const cases = [
    { _id: ORG_ID, organizationId: new mongoose.Types.ObjectId(), type: "ORGANIZATION", ownerUserId: null, status: "ACTIVE" },
    { _id: new mongoose.Types.ObjectId(), organizationId: ORG_ID, type: "ORGANIZATION", ownerUserId: null, status: "ACTIVE" },
    { _id: ORG_ID, organizationId: null, type: "PERSONAL", ownerUserId: USER_ID, status: "ACTIVE" },
  ];
  for (const conflict of cases) {
    const models = createModels();
    models.workspaces.push(conflict);
    await assert.rejects(createWorkspaceService(models).ensureOrganizationWorkspace(ORG_ID), { status: 409, code: "WORKSPACE_MAPPING_CONFLICT" });
    assert.equal(models.workspaces.length, 1);
  }
});

test("missing, inactive, and provisioning Organizations cannot receive Workspaces", async () => {
  const missing = createModels({ organizationModel: { async findOne() { return null; } } });
  await assert.rejects(createWorkspaceService(missing).ensureOrganizationWorkspace(ORG_ID), { status: 404, code: "ORGANIZATION_NOT_FOUND" });

  for (const status of ["INACTIVE", "PROVISIONING"]) {
    const models = createModels({ organizationModel: { async findOne() { return { _id: ORG_ID, status }; } } });
    await assert.rejects(createWorkspaceService(models).ensureOrganizationWorkspace(ORG_ID), { status: 409, code: "ORGANIZATION_NOT_ACTIVE" });
    assert.equal(models.workspaces.length, 0);
  }
});

test("valid Organization PROVISIONING Workspace is recovered only while Organization remains ACTIVE", async () => {
  const models = createModels();
  models.workspaces.push({ _id: ORG_ID, organizationId: ORG_ID, type: "ORGANIZATION", ownerUserId: null, status: "PROVISIONING" });
  const originalUpdate = models.workspaceModel.updateOne.bind(models.workspaceModel);
  let activationFilter;
  models.workspaceModel.updateOne = async (filter, update) => {
    activationFilter = filter;
    return originalUpdate(filter, update);
  };
  const result = await createWorkspaceService(models).ensureOrganizationWorkspace(ORG_ID);
  assert.equal(result.status, "ACTIVE");
  assert.equal(String(activationFilter._id), String(ORG_ID));
  assert.equal(activationFilter.type, "ORGANIZATION");
  assert.equal(String(activationFilter.organizationId), String(ORG_ID));
  assert.equal(activationFilter.status, "PROVISIONING");

  const deactivated = createModels({ organizationModel: {
    async findOne() {
      this.calls = (this.calls ?? 0) + 1;
      return { _id: ORG_ID, status: this.calls === 1 ? "ACTIVE" : "INACTIVE" };
    },
  } });
  deactivated.workspaces.push({ _id: ORG_ID, organizationId: ORG_ID, type: "ORGANIZATION", ownerUserId: null, status: "PROVISIONING" });
  await assert.rejects(createWorkspaceService(deactivated).ensureOrganizationWorkspace(ORG_ID), { status: 409, code: "ORGANIZATION_NOT_ACTIVE" });
  assert.equal(deactivated.workspaces[0].status, "PROVISIONING");
});

test("Organization activation failure preserves PROVISIONING Workspace for retry", async () => {
  const models = createModels({ workspaceModel: { async updateOne() { throw new Error("database unavailable"); } } });
  await assert.rejects(createWorkspaceService(models).ensureOrganizationWorkspace(ORG_ID), { status: 503, code: "WORKSPACE_PROVISIONING" });
  assert.equal(models.workspaces.length, 1);
  assert.equal(models.workspaces[0].status, "PROVISIONING");
});

test("inactive Organization Workspace is rejected and preserved", async () => {
  const models = createModels();
  models.workspaces.push({ _id: ORG_ID, organizationId: ORG_ID, type: "ORGANIZATION", ownerUserId: null, status: "INACTIVE" });
  await assert.rejects(createWorkspaceService(models).ensureOrganizationWorkspace(ORG_ID), { status: 409, code: "WORKSPACE_INACTIVE" });
  assert.equal(models.workspaces[0].status, "INACTIVE");
});

test("duplicate Organization reference race reloads the exact winner", async () => {
  const models = createModels({ workspaceModel: { async create() {
    models.workspaces.push({ _id: ORG_ID, organizationId: ORG_ID, type: "ORGANIZATION", ownerUserId: null, status: "PROVISIONING" });
    throw Object.assign(new Error("duplicate"), { code: 11000, keyPattern: { organizationId: 1 } });
  } } });
  const result = await createWorkspaceService(models).ensureOrganizationWorkspace(ORG_ID);
  assert.equal(result.status, "ACTIVE");
});

test("duplicate _id collision with an inconsistent Workspace becomes mapping conflict", async () => {
  const models = createModels({ workspaceModel: { async create(data) {
    models.workspaces.push({ _id: data._id, organizationId: new mongoose.Types.ObjectId(), type: "ORGANIZATION", ownerUserId: null, status: "ACTIVE" });
    throw Object.assign(new Error("duplicate"), { code: 11000, keyPattern: { _id: 1 } });
  } } });
  await assert.rejects(createWorkspaceService(models).ensureOrganizationWorkspace(ORG_ID), { status: 409, code: "WORKSPACE_MAPPING_CONFLICT" });
});

test("unknown duplicate-key errors return safe generic conflict", async () => {
  const models = createModels({ workspaceModel: { async create() { throw Object.assign(new Error("secret mongo detail"), { code: 11000, keyPattern: { unexpected: 1 } }); } } });
  await assert.rejects(createWorkspaceService(models).ensurePersonalWorkspace(USER_ID), (error) => {
    assert.equal(error.status, 409);
    assert.equal(error.code, "WORKSPACE_CONFLICT");
    assert.equal(error.message.includes("secret"), false);
    return true;
  });
});

test("findWorkspaceById validates IDs and returns a safe not-found error", async () => {
  const service = createWorkspaceService(createModels());
  await assert.rejects(service.findWorkspaceById("bad-id"), { status: 400, code: "INVALID_ID" });
  await assert.rejects(service.findWorkspaceById(ORG_ID), { status: 404, code: "WORKSPACE_NOT_FOUND" });
});
