import test from "node:test";
import assert from "node:assert/strict";
import Workspace from "../models/workspace.model.js";

const USER_ID = "507f1f77bcf86cd799439011";
const ORG_ID = "507f1f77bcf86cd799439012";

test("Workspace validates PERSONAL and ORGANIZATION ownership shapes and timestamps", async () => {
  const personal = new Workspace({ type: "PERSONAL", ownerUserId: USER_ID });
  await personal.validate();
  assert.equal(personal.status, "PROVISIONING");
  assert.equal(personal.organizationId, null);

  const organization = new Workspace({ type: "ORGANIZATION", organizationId: ORG_ID });
  await organization.validate();
  assert.equal(organization.status, "PROVISIONING");
  assert.equal(organization.ownerUserId, null);
  assert.equal(Workspace.schema.path("type").options.immutable, true);
  assert.equal(Workspace.schema.path("ownerUserId").options.immutable, true);
  assert.equal(Workspace.schema.path("organizationId").options.immutable, true);
  assert.equal(Workspace.schema.options.timestamps, true);
  assert.equal(Workspace.schema.options.autoIndex, false);
});

test("Workspace rejects missing and conflicting ownership references", async () => {
  const cases = [
    [{ type: "PERSONAL" }, "ownerUserId"],
    [{ type: "ORGANIZATION" }, "organizationId"],
    [{ type: "PERSONAL", ownerUserId: USER_ID, organizationId: ORG_ID }, "organizationId"],
    [{ type: "ORGANIZATION", organizationId: ORG_ID, ownerUserId: USER_ID }, "ownerUserId"],
    [{ type: "PERSONAL", organizationId: ORG_ID }, "ownerUserId"],
    [{ type: "ORGANIZATION", ownerUserId: USER_ID }, "organizationId"],
  ];

  for (const [input, expectedPath] of cases) {
    await assert.rejects(new Workspace(input).validate(), (error) => Boolean(error.errors[expectedPath]));
  }
});

test("Workspace rejects invalid type and status values", async () => {
  await assert.rejects(new Workspace({ type: "TEAM", ownerUserId: USER_ID }).validate(), (error) => Boolean(error.errors.type));
  await assert.rejects(new Workspace({ type: "PERSONAL", ownerUserId: USER_ID, status: "DELETED" }).validate(), (error) => Boolean(error.errors.status));
  for (const status of ["PROVISIONING", "ACTIVE", "INACTIVE"]) {
    await new Workspace({ type: "PERSONAL", ownerUserId: USER_ID, status }).validate();
  }
});

test("Workspace declares typed partial unique indexes and the type/status lookup index", () => {
  const indexes = Workspace.schema.indexes();
  const personal = indexes.find(([keys]) => keys.ownerUserId === 1);
  const organization = indexes.find(([keys]) => keys.organizationId === 1);
  const lookup = indexes.find(([keys]) => keys.type === 1 && keys.status === 1);

  assert.equal(personal[1].unique, true);
  assert.equal(personal[1].name, "uniq_workspace_personal_owner");
  assert.deepEqual(personal[1].partialFilterExpression, {
    type: "PERSONAL",
    ownerUserId: { $type: "objectId" },
  });
  assert.equal(organization[1].unique, true);
  assert.equal(organization[1].name, "uniq_workspace_organization");
  assert.deepEqual(organization[1].partialFilterExpression, {
    type: "ORGANIZATION",
    organizationId: { $type: "objectId" },
  });
  assert.equal(lookup[1].unique, undefined);
  assert.equal(lookup[1].name, "idx_workspace_type_status");
});
