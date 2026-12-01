import test from "node:test";
import assert from "node:assert/strict";
import {
  createOrganizationSlug,
  normalizeOrganizationName,
  validateCreateOrganizationBody,
} from "../validators/organization.validators.js";

test("organization name, slug, and industry are normalized", () => {
  const value = validateCreateOrganizationBody({ name: "  Northstar   Health Group ", industry: " Healthcare " });
  assert.deepEqual(value, {
    name: "Northstar Health Group",
    slug: "northstar-health-group",
    industry: "Healthcare",
  });
  assert.equal(createOrganizationSlug("Société Médicale"), "société-médicale");
  assert.equal(normalizeOrganizationName(" Acme\tInc "), "Acme Inc");
});

test("organization validation rejects empty, oversized, control-character names and trusted fields", () => {
  assert.throws(() => validateCreateOrganizationBody({ name: "   " }), { status: 400 });
  assert.throws(() => validateCreateOrganizationBody({ name: "a".repeat(121) }), { status: 400 });
  assert.throws(() => validateCreateOrganizationBody({ name: "Acme\u0001Inc" }), { status: 400 });
  assert.throws(() => validateCreateOrganizationBody({ name: "Acme", role: "PLATFORM_SUPER_ADMIN" }), { status: 400 });
  assert.throws(() => validateCreateOrganizationBody({ name: "Acme", createdBy: "spoofed" }), { status: 400 });
  assert.throws(() => validateCreateOrganizationBody({ name: "Acme", userId: "spoofed" }), { status: 400 });
});

test("industry must be text and within its length limit", () => {
  assert.throws(() => validateCreateOrganizationBody({ name: "Acme", industry: 7 }), { status: 400 });
  assert.throws(() => validateCreateOrganizationBody({ name: "Acme", industry: "x".repeat(101) }), { status: 400 });
});
