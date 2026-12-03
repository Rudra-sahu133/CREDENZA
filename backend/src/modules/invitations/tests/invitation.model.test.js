import test from "node:test";
import assert from "node:assert/strict";
import Invitation from "../models/invitation.model.js";

test("Invitation requires organization, normalized email, role, hashed token, inviter and expiry", async () => {
  const invalid = new Invitation({});
  await assert.rejects(invalid.validate(), (error) => {
    for (const field of ["organization", "email", "role", "tokenHash", "invitedBy", "expiresAt"]) assert.ok(error.errors[field]);
    return true;
  });
  const invitation = new Invitation({
    organization: "507f1f77bcf86cd799439011",
    email: " PERSON@EXAMPLE.COM ",
    role: "STAFF",
    tokenHash: "a".repeat(64),
    invitedBy: "507f1f77bcf86cd799439012",
    expiresAt: new Date(),
  });
  await invitation.validate();
  assert.equal(invitation.email, "person@example.com");
  assert.equal(invitation.status, "PENDING");
  assert.equal(invitation.acceptedAt, null);
  assert.equal(Invitation.schema.options.timestamps, true);
  assert.equal(Invitation.schema.path("tokenHash").options.select, false);
});

test("Invitation indexes hashed tokens uniquely and prevents duplicate pending email invitations", () => {
  const indexes = Invitation.schema.indexes();
  assert.ok(indexes.some(([fields, options]) => fields.tokenHash === 1 && options.unique));
  assert.ok(indexes.some(([fields, options]) => fields.organization === 1 && fields.email === 1 && options.unique && options.partialFilterExpression.status === "PENDING"));
});
