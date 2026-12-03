import test from "node:test";
import assert from "node:assert/strict";
import { validateCertificateId, validateCertificateListQuery, validateCreateCertificateBody, validateUpdateCertificateBody } from "../validators/certificate.validators.js";

const pro = "507f1f77bcf86cd799439012";

test("certificate create/update validators normalize permitted fields and reject untrusted fields", () => {
  const created = validateCreateCertificateBody({ professionalId: pro, certificateName: " First   Aid ", certificateNumber: " fa-3 ", issuingOrganization: " Safety Board ", issueDate: "2026-01-02", expiryDate: "2027-01-02", description: " Completed " });
  assert.equal(created.certificateName, "First Aid");
  assert.equal(created.certificateNumber, "FA-3");
  assert.equal(created.issuingOrganization, "Safety Board");
  assert.equal(created.issueDate.toISOString(), "2026-01-02T00:00:00.000Z");
  assert.equal(created.expiryDate.toISOString(), "2027-01-02T00:00:00.000Z");
  assert.equal(validateUpdateCertificateBody({ certificateName: "Renamed" }).certificateName, "Renamed");
  for (const key of ["organization", "createdBy", "updatedBy", "status", "role"]) {
    assert.throws(() => validateCreateCertificateBody({ professionalId: pro, certificateName: "Name", issuingOrganization: "Org", issueDate: "2026-01-01", [key]: "spoof" }), { status: 400 });
    assert.throws(() => validateUpdateCertificateBody({ [key]: "spoof" }), { status: 400 });
  }
  assert.throws(() => validateUpdateCertificateBody({}), { status: 400 });
});

test("certificate validators reject malformed dates, invalid ranges, types, and overlong fields", () => {
  for (const issueDate of ["2026-02-30", "01/02/2026", new Date()]) assert.throws(() => validateCreateCertificateBody({ professionalId: pro, certificateName: "Name", issuingOrganization: "Issuer", issueDate }), { status: 400 });
  assert.throws(() => validateCreateCertificateBody({ professionalId: pro, certificateName: "Name", issuingOrganization: "Issuer", issueDate: "2026-04-01", expiryDate: "2026-03-31" }), { status: 400, code: "INVALID_DATE_RANGE" });
  assert.throws(() => validateUpdateCertificateBody({ certificateName: 100 }), { status: 400 });
  assert.throws(() => validateUpdateCertificateBody({ expiryDate: "2026-03-01" }, { issueDate: new Date("2026-04-01T00:00:00Z") }), { status: 400, code: "INVALID_DATE_RANGE" });
});

test("certificate list validator handles filters, sorting, pagination bounds and IDs", () => {
  assert.deepEqual(validateCertificateListQuery({}), { search: null, professionalId: null, status: "ACTIVE", expiryState: null, page: 1, limit: 20, sortBy: "expiryDate", sortOrder: "asc" });
  assert.equal(validateCertificateListQuery({ status: "all", expiryState: "no_expiry", page: "3", limit: "100", sortBy: "certificateName", sortOrder: "DESC" }).expiryState, "NO_EXPIRY");
  for (const query of [{ organization: "spoof" }, { status: "PENDING" }, { expiryState: "UNKNOWN" }, { limit: "101" }, { sortBy: "professional" }, { professionalId: "bad" }]) assert.throws(() => validateCertificateListQuery(query), { status: 400 });
  assert.equal(validateCertificateId("507f1f77bcf86cd799439012"), "507f1f77bcf86cd799439012");
  assert.throws(() => validateCertificateId("invalid"), { status: 400 });
});
