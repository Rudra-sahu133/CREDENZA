import test from "node:test";
import assert from "node:assert/strict";
import { validateActiveOrganizationBody } from "../validators/organization-context.validators.js";

test("active organization selection accepts only a valid organization ID", () => {
  assert.equal(validateActiveOrganizationBody({ organizationId: "507f1f77bcf86cd799439011" }), "507f1f77bcf86cd799439011");
  for (const body of [
    {},
    { organizationId: "not-an-id" },
    { organizationId: "507f1f77bcf86cd799439011", role: "ORG_ADMIN" },
  ]) {
    assert.throws(() => validateActiveOrganizationBody(body), { status: 400 });
  }
});
