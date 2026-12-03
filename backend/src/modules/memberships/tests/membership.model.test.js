import test from "node:test";
import assert from "node:assert/strict";
import Membership from "../models/membership.model.js";

test("Membership requires user, organization, and role; defaults to provisioning", async () => {
  const invalid = new Membership({});
  await assert.rejects(invalid.validate(), (error) => {
    assert.ok(error.errors.user);
    assert.ok(error.errors.organization);
    assert.ok(error.errors.role);
    return true;
  });

  const membership = new Membership({
    user: "507f1f77bcf86cd799439011",
    organization: "507f1f77bcf86cd799439012",
    role: "ORG_ADMIN",
  });
  await membership.validate();
  assert.equal(membership.status, "PROVISIONING");
  assert.ok(membership.joinedAt instanceof Date);
  assert.equal(Membership.schema.options.timestamps, true);
});

test("Membership uses a compound unique user/organization index and supports organization roles", async () => {
  const uniqueIndex = Membership.schema.indexes().find(([fields, options]) =>
    options.unique && fields.user === 1 && fields.organization === 1,
  );
  assert.ok(uniqueIndex);

  for (const role of ["ORG_ADMIN", "OPERATIONS", "STAFF"]) {
    const membership = new Membership({ user: "507f1f77bcf86cd799439011", organization: "507f1f77bcf86cd799439012", role });
    await membership.validate();
  }
  const invalidRole = new Membership({ user: "507f1f77bcf86cd799439011", organization: "507f1f77bcf86cd799439012", role: "PLATFORM_SUPER_ADMIN" });
  await assert.rejects(invalidRole.validate(), (error) => Boolean(error.errors.role));
});
