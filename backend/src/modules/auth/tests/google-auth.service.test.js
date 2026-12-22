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

test("findOrCreateUser distinguishes new registrations from existing logins via upsert metadata", async () => {
  const createdUser = { _id: "user-new", googleId: identity.googleId };
  const newResult = await createGoogleAuthService({
    findOneAndUpdate: async (_filter, _update, options) => {
      assert.equal(options.includeResultMetadata, true);
      return { value: createdUser, lastErrorObject: { updatedExisting: false, upserted: "user-new" } };
    },
  }).findOrCreateUser(identity);
  assert.deepEqual(newResult, { user: createdUser, isNewUser: true });

  const existingUser = { _id: "user-existing", googleId: identity.googleId };
  const existingResult = await createGoogleAuthService({
    findOneAndUpdate: async () => ({ value: existingUser, lastErrorObject: { updatedExisting: true } }),
  }).findOrCreateUser(identity);
  assert.deepEqual(existingResult, { user: existingUser, isNewUser: false });
});

test("duplicate concurrent Google account creation resolves to the existing same identity", async () => {
  const existing = { _id: "user-1", googleId: identity.googleId };
  const userModel = {
    findOneAndUpdate: async () => { throw { code: 11000 }; },
    findOne: async (query) => query.googleId === identity.googleId ? existing : null,
  };
  const result = await createGoogleAuthService(userModel).findOrCreateUser(identity);
  assert.deepEqual(result, { user: existing, isNewUser: false });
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
