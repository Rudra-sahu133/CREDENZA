import test from "node:test";
import assert from "node:assert/strict";
import User from "../../users/models/user.model.js";

test("User requires the Google identity and verified identity fields", async () => {
  const user = new User({});
  await assert.rejects(user.validate(), (error) => {
    assert.ok(error.errors.googleId);
    assert.ok(error.errors.name);
    assert.ok(error.errors.email);
    return true;
  });
});

test("User normalizes email and has unique Google ID and email indexes", async () => {
  const user = new User({
    googleId: "google-subject-1",
    name: "CREDENZA Test User",
    email: " USER@Example.COM ",
    emailVerified: true,
  });
  await user.validate();

  assert.equal(user.email, "user@example.com");
  assert.equal(user.picture, null);
  assert.equal(user.emailVerified, true);
  assert.equal(new User().emailVerified, false);
  const uniqueIndexes = User.schema.indexes().filter(([, options]) => options.unique);
  assert.deepEqual(uniqueIndexes.map(([fields]) => Object.keys(fields)[0]).sort(), ["email", "googleId"]);
  assert.equal(User.schema.options.timestamps, true);
  assert.equal(User.schema.path("role"), undefined);
  assert.equal(User.schema.path("organizationId"), undefined);
});

test("User rejects malformed email", async () => {
  const user = new User({ googleId: "subject", name: "Name", email: "not-an-email", emailVerified: true });
  await assert.rejects(user.validate(), (error) => Boolean(error.errors.email));
});
