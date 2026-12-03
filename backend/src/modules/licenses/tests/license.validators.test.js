import test from "node:test";
import assert from "node:assert/strict";
import { validateCreateLicenseBody, validateLicenseDate, validateLicenseId, validateLicenseListQuery, validateRenewLicenseBody, validateUpdateLicenseBody } from "../validators/license.validators.js";

const id = "507f1f77bcf86cd799439011";
const base = { professionalId: id, licenseType: " CPA ", licenseNumber: " cpa-1 ", issuingAuthority: " board ", jurisdiction: " ca ", issueDate: "2026-01-01", expiryDate: "2026-12-31" };
test("create normalizes allowed data and rejects client-controlled fields", () => {
  const result = validateCreateLicenseBody(base);
  assert.equal(result.licenseNumber, "CPA-1");
  assert.equal(result.jurisdiction, "CA");
  assert.equal(result.issueDate.toISOString(), "2026-01-01T00:00:00.000Z");
  for (const field of ["organization", "organizationId", "createdBy", "updatedBy", "status", "renewals", "_id"]) assert.throws(() => validateCreateLicenseBody({ ...base, [field]: "spoof" }), { status: 400 });
});

test("update rejects professional, organization, actor, renewal, and inactive status changes", () => {
  for (const field of ["professional", "professionalId", "organization", "createdBy", "updatedBy", "renewals", "_id"]) assert.throws(() => validateUpdateLicenseBody({ [field]: "spoof" }), { status: 400 });
  assert.throws(() => validateUpdateLicenseBody({ status: "INACTIVE" }), { status: 400 });
  assert.throws(() => validateUpdateLicenseBody({ expiryDate: "2025-01-01" }, { issueDate: new Date("2026-01-01"), expiryDate: new Date("2026-12-31") }), { status: 400 });
});

test("strict date, renewal and list query validation", () => {
  for (const bad of ["2026-2-01", "2026-02-30", "1899-12-31", "2026-01-01T00:00:00Z"]) assert.throws(() => validateLicenseDate(bad, "Date"), { status: 400 });
  assert.throws(() => validateLicenseId("bad"), { status: 400 });
  assert.throws(() => validateRenewLicenseBody({ newExpiryDate: "2026-01-01", role: "STAFF" }), { status: 400 });
  assert.throws(() => validateRenewLicenseBody({ newExpiryDate: "2026-01-01", notes: "x".repeat(501) }), { status: 400 });
  assert.deepEqual(validateLicenseListQuery({}), { search: null, professionalId: null, status: "ACTIVE_AND_PENDING", expiryState: null, page: 1, limit: 20, sortBy: "expiryDate", sortOrder: "asc" });
  assert.equal(validateLicenseListQuery({ status: "all", expiryState: "due_soon", professionalId: id, limit: "100" }).expiryState, "DUE_SOON");
  for (const query of [{ organizationId: "x" }, { professionalId: "nope" }, { status: "ACTIVE_AND_PENDING" }, { expiryState: "SOON" }, { limit: "101" }, { sortBy: "licenseNumber" }]) assert.throws(() => validateLicenseListQuery(query), { status: 400 });
});
