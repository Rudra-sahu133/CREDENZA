import test from "node:test";
import assert from "node:assert/strict";
import { createOrganizationController } from "../controllers/organization.controller.js";

test("active organization is stored in the session only after service membership verification", async () => {
  let selectedFor;
  let sessionSaved = false;
  const controller = createOrganizationController({
    async selectActiveForUser(userId, organizationId) {
      selectedFor = { userId, organizationId };
      return {
        organization: { id: organizationId, name: "Northstar" },
        membership: { id: "membership-1", role: "OPERATIONS", status: "ACTIVE" },
      };
    },
  });
  const req = {
    authenticatedUser: { _id: "verified-user" },
    body: { organizationId: "507f1f77bcf86cd799439011" },
    session: { save(callback) { sessionSaved = true; callback(null); } },
  };
  let response;
  await controller.selectActive(req, {
    status(code) { this.statusCode = code; return this; },
    json(body) { response = { statusCode: this.statusCode, body }; },
  }, (error) => { throw error; });

  assert.deepEqual(selectedFor, { userId: "verified-user", organizationId: req.body.organizationId });
  assert.equal(req.session.activeOrganizationId, req.body.organizationId);
  assert.equal(sessionSaved, true);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.membership.role, "OPERATIONS");
});

test("active organization selection rejects extra client-supplied role data", async () => {
  let serviceCalled = false;
  const controller = createOrganizationController({
    async selectActiveForUser() { serviceCalled = true; },
  });
  let error;
  await controller.selectActive({ body: { organizationId: "507f1f77bcf86cd799439011", role: "ORG_ADMIN" } }, {}, (value) => { error = value; });
  assert.equal(error.status, 400);
  assert.equal(serviceCalled, false);
});
