import test from "node:test";
import assert from "node:assert/strict";
import { requireOrganizationMembership } from "../../../middleware/require-organization-membership.js";

const ORG_ID = "507f1f77bcf86cd799439011";

test("organization context comes from server session and an active membership, not request parameters", async () => {
  const membership = { user: "user-1", organization: ORG_ID, role: "STAFF", status: "ACTIVE" };
  const middleware = requireOrganizationMembership({
    membershipModel: { async findOne(filter) { assert.equal(filter.organization, ORG_ID); return membership; } },
    organizationModel: { async findOne(filter) { assert.equal(filter._id, ORG_ID); return { _id: ORG_ID, status: "ACTIVE" }; } },
  });
  const req = { authenticatedUser: { _id: "user-1" }, session: { userId: "user-1", activeOrganizationId: ORG_ID }, params: { organizationId: "untrusted-org" } };
  let error;
  await new Promise((resolve) => middleware(req, {}, (cause) => { error = cause; resolve(); }));
  assert.equal(error, undefined);
  assert.equal(req.organization._id, ORG_ID);
  assert.equal(req.organizationMembership, membership);
});

test("users with multiple memberships require an active server-side organization context", async () => {
  const middleware = requireOrganizationMembership({
    membershipModel: { find() { return { limit: async () => [{ organization: ORG_ID }, { organization: "507f1f77bcf86cd799439099" }] }; } },
    organizationModel: {},
  });
  let error;
  await new Promise((resolve) => middleware({ authenticatedUser: { _id: "user-1" }, session: {} }, {}, (cause) => { error = cause; resolve(); }));
  assert.equal(error.status, 409);
  assert.equal(error.code, "ACTIVE_ORGANIZATION_REQUIRED");
});

test("a session organization without a current active membership is denied", async () => {
  const middleware = requireOrganizationMembership({
    membershipModel: { async findOne() { return null; } },
    organizationModel: {},
  });
  let error;
  await new Promise((resolve) => middleware({ authenticatedUser: { _id: "user-1" }, session: { activeOrganizationId: ORG_ID } }, {}, (cause) => { error = cause; resolve(); }));
  assert.equal(error.status, 403);
  assert.equal(error.code, "ORGANIZATION_ACCESS_DENIED");
});
