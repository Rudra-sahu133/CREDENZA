import test from "node:test";
import assert from "node:assert/strict";
import Professional from "../models/professional.model.js";

const organizationId = "507f1f77bcf86cd799439011";
const anotherOrganizationId = "507f1f77bcf86cd799439013";
const userId = "507f1f77bcf86cd799439012";

function validProfessional(overrides = {}) {
  return new Professional({
    organization: organizationId,
    firstName: "Ada",
    lastName: "Lovelace",
    createdBy: userId,
    updatedBy: userId,
    ...overrides,
  });
}

test("Professional requires organization, names, createdBy, and updatedBy", async () => {
  const professional = new Professional({});
  await assert.rejects(professional.validate(), (error) => {
    for (const field of ["organization", "firstName", "lastName", "createdBy", "updatedBy"]) {
      assert.ok(error.errors[field], `expected ${field} validation error`);
    }
    return true;
  });
});

test("Professional trims names and optional text, lowercases email, and uppercases employeeId", async () => {
  const professional = validProfessional({
    firstName: "  Ada  ",
    lastName: " Lovelace ",
    email: " ADA@EXAMPLE.COM ",
    phone: "  +1 555 0100  ",
    jobTitle: "  Mathematician  ",
    department: "  Research  ",
    employeeId: "  emp-42  ",
  });

  await professional.validate();

  assert.equal(professional.firstName, "Ada");
  assert.equal(professional.lastName, "Lovelace");
  assert.equal(professional.email, "ada@example.com");
  assert.equal(professional.phone, "+1 555 0100");
  assert.equal(professional.jobTitle, "Mathematician");
  assert.equal(professional.department, "Research");
  assert.equal(professional.employeeId, "EMP-42");
});

test("email, phone, jobTitle, department, and employeeId are optional", async () => {
  const professional = validProfessional();

  await professional.validate();

  assert.equal(professional.email, null);
  assert.equal(professional.phone, null);
  assert.equal(professional.jobTitle, null);
  assert.equal(professional.department, null);
  assert.equal(professional.employeeId, null);
});

test("profession defaults to null and accepts only the supported enum values", async () => {
  const professional = validProfessional();
  await professional.validate();
  assert.equal(professional.profession, null);
  for (const profession of ["CPA", "ATTORNEY", "OTHER"]) {
    const record = validProfessional({ profession });
    await record.validate();
    assert.equal(record.profession, profession);
  }
  await assert.rejects(validProfessional({ profession: "DOCTOR" }).validate(), (error) => Boolean(error.errors.profession));
});

test("Professional defaults status to ACTIVE and accepts INACTIVE only", async () => {
  const professional = validProfessional();
  await professional.validate();
  assert.equal(professional.status, "ACTIVE");

  const inactive = validProfessional({ status: "INACTIVE" });
  await inactive.validate();
  assert.equal(inactive.status, "INACTIVE");

  await assert.rejects(validProfessional({ status: "ARCHIVED" }).validate(), (error) => Boolean(error.errors.status));
});

test("Professional enables timestamps and references Organization and User models", () => {
  assert.equal(Professional.schema.options.timestamps, true);
  assert.equal(Professional.schema.path("organization").options.ref, "Organization");
  assert.equal(Professional.schema.path("createdBy").options.ref, "User");
  assert.equal(Professional.schema.path("updatedBy").options.ref, "User");
  assert.equal(Professional.schema.path("organization").options.immutable, true);
  assert.equal(Professional.schema.path("createdBy").options.immutable, true);
});

test("Professional indexes organization status and organization employee ID uniquely when set", () => {
  const indexes = Professional.schema.indexes();
  assert.ok(indexes.some(([fields]) => fields.organization === 1 && fields.status === 1));

  const employeeIdIndex = indexes.find(([fields]) => fields.organization === 1 && fields.employeeId === 1);
  assert.ok(employeeIdIndex, "expected compound organization and employeeId index");
  assert.equal(employeeIdIndex[1].unique, true);
  assert.deepEqual(employeeIdIndex[1].partialFilterExpression, { organization: { $type: "objectId" }, employeeId: { $type: "string" } });

  const firstTenantRecord = validProfessional({ employeeId: " emp-7 " });
  const secondTenantRecord = validProfessional({ organization: anotherOrganizationId, employeeId: "EMP-7" });
  assert.equal(firstTenantRecord.employeeId, "EMP-7");
  assert.equal(secondTenantRecord.employeeId, "EMP-7");
  assert.notEqual(String(firstTenantRecord.organization), String(secondTenantRecord.organization));
});
