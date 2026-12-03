import test from "node:test";
import assert from "node:assert/strict";
import {
  validateCreateProfessionalBody,
  validateProfessionalId,
  validateProfessionalListQuery,
  validateUpdateProfessionalBody,
} from "../validators/professional.validators.js";

test("create validator requires names and normalizes permitted fields", () => {
  assert.deepEqual(validateCreateProfessionalBody({
    firstName: " Ada ", lastName: " LOVELACE ", email: " ADA@EXAMPLE.COM ", employeeId: " emp-4 ", profession: "CPA",
  }), {
    firstName: "Ada", lastName: "LOVELACE", email: "ada@example.com", phone: null,
    jobTitle: null, department: null, employeeId: "EMP-4", profession: "CPA",
  });
  assert.throws(() => validateCreateProfessionalBody({ firstName: "Ada" }), { status: 400 });
  assert.throws(() => validateCreateProfessionalBody({ firstName: " ", lastName: "Lovelace" }), { status: 400 });
});

test("profession create/update values and list filter are strictly validated", () => {
  assert.equal(validateCreateProfessionalBody({ firstName: "Ada", lastName: "Lovelace" }).profession, null);
  assert.equal(validateUpdateProfessionalBody({ profession: "ATTORNEY" }).profession, "ATTORNEY");
  assert.equal(validateUpdateProfessionalBody({ profession: null }).profession, null);
  for (const value of ["cpa", "DOCTOR", 4, " CPA "]) {
    assert.throws(() => validateCreateProfessionalBody({ firstName: "Ada", lastName: "Lovelace", profession: value }), { status: 400 });
    assert.throws(() => validateUpdateProfessionalBody({ profession: value }), { status: 400 });
  }
  assert.equal(validateProfessionalListQuery({ profession: "OTHER" }).profession, "OTHER");
  assert.equal(validateProfessionalListQuery({}).profession, null);
  assert.throws(() => validateProfessionalListQuery({ profession: "DOCTOR" }), { status: 400 });
});

test("create and update reject untrusted and unsupported fields", () => {
  for (const field of ["organization", "organizationId", "ownerId", "createdBy", "updatedBy", "status", "role"]) {
    assert.throws(() => validateCreateProfessionalBody({ firstName: "Ada", lastName: "Lovelace", [field]: "spoof" }), { status: 400 });
    assert.throws(() => validateUpdateProfessionalBody({ [field]: "spoof" }), { status: 400 });
  }
  assert.throws(() => validateUpdateProfessionalBody({}), { status: 400 });
  assert.throws(() => validateUpdateProfessionalBody({ firstName: " " }), { status: 400 });
});

test("input validates text types, lengths, control characters, and email syntax", () => {
  assert.throws(() => validateCreateProfessionalBody({ firstName: "Ada", lastName: "Lovelace", phone: 123 }), { status: 400 });
  assert.throws(() => validateCreateProfessionalBody({ firstName: "Ada", lastName: "Lovelace", email: "not-an-email" }), { status: 400 });
  assert.throws(() => validateCreateProfessionalBody({ firstName: "A".repeat(81), lastName: "Lovelace" }), { status: 400 });
  assert.throws(() => validateUpdateProfessionalBody({ department: "bad\u0001value" }), { status: 400 });
});

test("list query defaults and validates filters, pagination and sort allowlist", () => {
  assert.deepEqual(validateProfessionalListQuery({}), {
    q: null, status: "ACTIVE", profession: null, page: 1, limit: 20, sortBy: "createdAt", sortOrder: "desc",
  });
  assert.deepEqual(validateProfessionalListQuery({ q: " Ada ", status: "inactive", page: "2", limit: "100", sortBy: "lastName", sortOrder: "ASC" }), {
    q: "Ada", status: "INACTIVE", profession: null, page: 2, limit: 100, sortBy: "lastName", sortOrder: "asc",
  });
  assert.equal(validateProfessionalListQuery({ status: "all" }).status, "ALL");
  for (const query of [
    { organizationId: "tenant" }, { status: "DELETED" }, { sortBy: "email" },
    { sortOrder: "random" }, { page: "0" }, { limit: "101" }, { limit: ["10", "20"] },
  ]) assert.throws(() => validateProfessionalListQuery(query), { status: 400 });
});

test("professional ID validator accepts only ObjectId strings", () => {
  assert.equal(validateProfessionalId("507f1f77bcf86cd799439011"), "507f1f77bcf86cd799439011");
  assert.throws(() => validateProfessionalId("professional-1"), { status: 400 });
});
