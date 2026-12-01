import test from "node:test";
import assert from "node:assert/strict";
import { createGoogleAuthService } from "../services/google-auth.service.js";

const identity = {
  googleId: "google-subject-1",
  name: "Test User",
  email: "test@example.com",
  picture: null,
  emailVerified: true,
};

test("duplicate concurrent Google account creation resolves to the existing same identity", async () => {
  const existing = { _id: "user-1", googleId: identity.googleId };
  const userModel = {
    findOneAndUpdate: async () => { throw { code: 11000 }; },
    findOne: async (query) => query.googleId === identity.googleId ? existing : null,
  };
  const result = await createGoogleAuthService(userModel).findOrCreateUser(identity);
  assert.equal(result, existing);
});

test("a unique email conflict never links a different Google identity", async () => {
  const userModel = {
    findOneAndUpdate: async () => { throw { code: 11000 }; },
    findOne: async () => null,
  };
  await assert.rejects(
    createGoogleAuthService(userModel).findOrCreateUser(identity),
    (error) => error.status === 409 && /cannot be linked/.test(error.message),
  );
});
