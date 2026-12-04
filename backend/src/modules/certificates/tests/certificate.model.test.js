import test from "node:test";
import assert from "node:assert/strict";
import Certificate from "../models/certificate.model.js";

const org = "507f1f77bcf86cd799439011";
const professional = "507f1f77bcf86cd799439012";
const user = "507f1f77bcf86cd799439013";
const valid = (overrides = {}) => new Certificate({ organization: org, professional, certificateName: "First Aid", issuingOrganization: "Safety Board", issueDate: "2026-02-03", createdBy: user, updatedBy: user, ...overrides });

test("Certificate requires organization, professional, name, issuer, issue date, and actors", async () => {
  await assert.rejects(new Certificate({}).validate(), (error) => ["organization", "professional", "certificateName", "issuingOrganization", "issueDate", "createdBy", "updatedBy"].every((field) => error.errors[field]));
});

test("Certificate trims text, allows optional number and expiry, and stores date-only values at UTC midnight", async () => {
  const certificate = valid({ certificateName: "  First   Aid ", certificateNumber: " cert-9 ", issuingOrganization: "  Safety  Board ", issueDate: "2026-02-03", expiryDate: "2028-05-06", description: "  Course completion  " });
  await certificate.validate();
  assert.equal(certificate.certificateName, "First   Aid");
  assert.equal(certificate.certificateNumber, "CERT-9");
  assert.equal(certificate.issuingOrganization, "Safety  Board");
  assert.equal(certificate.description, "Course completion");
  assert.equal(certificate.issueDate.toISOString(), "2026-02-03T00:00:00.000Z");
  assert.equal(certificate.expiryDate.toISOString(), "2028-05-06T00:00:00.000Z");
  assert.equal(certificate.status, "ACTIVE");
  const noExpiry = valid();
  await noExpiry.validate();
  assert.equal(noExpiry.certificateNumber, null);
  assert.equal(noExpiry.expiryDate, null);
  assert.equal(noExpiry.status, "ACTIVE");
});

test("Certificate references, immutable tenant, timestamps, and indexes follow the module contract", () => {
  assert.equal(Certificate.schema.options.timestamps, true);
  for (const [field, ref] of [["organization", "Organization"], ["professional", "Professional"], ["createdBy", "User"], ["updatedBy", "User"]]) assert.equal(Certificate.schema.path(field).options.ref, ref);
  for (const field of ["organization", "professional", "createdBy"]) assert.equal(Certificate.schema.path(field).options.immutable, true);
  const indexes = Certificate.schema.indexes();
  assert.ok(indexes.some(([fields]) => fields.organization === 1 && fields.status === 1 && fields.expiryDate === 1));
  assert.ok(indexes.some(([fields]) => fields.organization === 1 && fields.professional === 1));
  const unique = indexes.find(([fields]) => fields.organization === 1 && fields.professional === 1 && fields.certificateNumber === 1);
  assert.equal(unique[1].unique, true);
  assert.deepEqual(unique[1].partialFilterExpression, { organization: { $type: "objectId" }, certificateNumber: { $type: "string" } });
});
