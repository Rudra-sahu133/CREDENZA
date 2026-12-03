import test from "node:test";
import assert from "node:assert/strict";
import { normalizeInvitationEmail, validateCreateInvitationBody, validateInvitationToken } from "../validators/invitation.validators.js";

test("invitation email is normalized and roles are validated", () => {
  assert.equal(normalizeInvitationEmail(" PERSON@Example.com "), "person@example.com");
  assert.deepEqual(validateCreateInvitationBody({ email: "USER@EXAMPLE.COM", role: "operations" }), { email: "user@example.com", role: "OPERATIONS" });
  assert.throws(() => validateCreateInvitationBody({ email: "x@example.com", role: "PLATFORM_SUPER_ADMIN" }), { status: 400 });
  assert.throws(() => validateCreateInvitationBody({ email: "x@example.com", role: "STAFF", organizationId: "untrusted" }), { status: 400 });
  assert.throws(() => normalizeInvitationEmail("bad-email"), { status: 400 });
});

test("invitation tokens must have the generated base64url format", () => {
  assert.throws(() => validateInvitationToken("short"), { status: 400 });
  assert.throws(() => validateInvitationToken("x".repeat(43) + "!"), { status: 400 });
  assert.equal(validateInvitationToken("x".repeat(43)).length, 43);
});
