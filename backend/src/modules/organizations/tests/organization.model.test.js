import test from "node:test";
import assert from "node:assert/strict";
import Organization from "../models/organization.model.js";

test("Organization validates required fields and stores timestamps", async () => {
  const invalid = new Organization({});
  await assert.rejects(invalid.validate(), (error) => {
    assert.ok(error.errors.name);
    assert.ok(error.errors.slug);
    assert.ok(error.errors.createdBy);
    return true;
  });

  const organization = new Organization({
    name: "Northstar Health",
    slug: "northstar-health",
    createdBy: "507f1f77bcf86cd799439011",
  });
  await organization.validate();
  assert.equal(organization.status, "PROVISIONING");
  assert.equal(organization.industry, null);
  assert.equal(Organization.schema.options.timestamps, true);
});

test("Organization indexes slug and creator uniquely", () => {
  const uniqueIndexes = Organization.schema.indexes().filter(([, options]) => options.unique);
  assert.deepEqual(
    uniqueIndexes.map(([fields]) => Object.keys(fields)[0]).sort(),
    ["createdBy", "slug"],
  );
});
