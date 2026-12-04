import test from "node:test";
import assert from "node:assert/strict";
import License from "../models/license.model.js";

const org = "507f1f77bcf86cd799439011";
const pro = "507f1f77bcf86cd799439012";
const user = "507f1f77bcf86cd799439013";
const date = (day) => new Date(`2026-01-${String(day).padStart(2, "0")}T12:34:56.000Z`);
function valid(overrides = {}) { return new License({ organization: org, professional: pro, licenseType: " CPA License ", licenseNumber: " cpa-9 ", issuingAuthority: " Board ", jurisdiction: " ca ", issueDate: date(1), expiryDate: date(2), createdBy: user, updatedBy: user, ...overrides }); }

test("License required fields and expiry validation", async () => {
  const empty = new License({});
  await assert.rejects(empty.validate(), (error) => ["organization", "professional", "licenseType", "licenseNumber", "issuingAuthority", "jurisdiction", "issueDate", "expiryDate", "createdBy", "updatedBy"].every((field) => error.errors[field]));
  await assert.rejects(valid({ issueDate: date(3), expiryDate: date(2) }).validate(), (error) => Boolean(error.errors.expiryDate));
});

test("License normalizes text and stores dates at UTC midnight", async () => {
  const license = valid();
  await license.validate();
  assert.equal(license.licenseType, "CPA License");
  assert.equal(license.licenseNumber, "CPA-9");
  assert.equal(license.issuingAuthority, "Board");
  assert.equal(license.jurisdiction, "CA");
  assert.equal(license.issueDate.toISOString(), "2026-01-01T00:00:00.000Z");
  assert.equal(license.expiryDate.toISOString(), "2026-01-02T00:00:00.000Z");
  assert.equal(license.status, "ACTIVE");
});

test("License references and immutable fields, timestamps, renewals bound and indexes", () => {
  assert.equal(License.schema.options.timestamps, true);
  for (const [field, ref] of [["organization", "Organization"], ["professional", "Professional"], ["createdBy", "User"], ["updatedBy", "User"]]) assert.equal(License.schema.path(field).options.ref, ref);
  for (const field of ["organization", "professional", "createdBy"]) assert.equal(License.schema.path(field).options.immutable, true);
  assert.equal(License.schema.path("renewals").options.validate.validator(Array(100).fill({})), true);
  assert.equal(License.schema.path("renewals").options.validate.validator(Array(101).fill({})), false);
  const indexes = License.schema.indexes();
  assert.ok(indexes.some(([fields]) => fields.organization === 1 && fields.professional === 1));
  assert.ok(indexes.some(([fields]) => fields.organization === 1 && fields.status === 1 && fields.expiryDate === 1));
  const unique = indexes.find(([fields]) => fields.organization === 1 && fields.jurisdiction === 1 && fields.licenseType === 1 && fields.licenseNumber === 1);
  assert.equal(unique[1].unique, true);
  assert.deepEqual(unique[1].partialFilterExpression, { organization: { $type: "objectId" }, licenseNumber: { $type: "string" } });
  assert.deepEqual(unique[1].collation, { locale: "en", strength: 2 });
});
