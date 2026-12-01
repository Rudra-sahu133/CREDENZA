import test from "node:test";
import assert from "node:assert/strict";
import { requireAuthenticatedUser } from "../../../middleware/require-authenticated-user.js";

test("authentication middleware rejects missing and unknown session users", async () => {
  const middleware = requireAuthenticatedUser({ findById: async () => null });
  let status;
  let body;
  const res = { status(value) { status = value; return this; }, json(value) { body = value; return this; } };

  await middleware({ session: {} }, res, () => assert.fail("should not call next"));
  assert.equal(status, 401);
  assert.deepEqual(body, { error: "Authentication required" });

  await middleware({ session: { userId: "deleted-user" } }, res, () => assert.fail("should not call next"));
  assert.equal(status, 401);
});

test("authentication middleware attaches the server-resolved user", async () => {
  const user = { _id: "user-1", email: "user@example.com" };
  const middleware = requireAuthenticatedUser({ findById: async (id) => id === "user-1" ? user : null });
  let nextCalled = false;
  const req = { session: { userId: "user-1" } };
  await middleware(req, {}, () => { nextCalled = true; });
  assert.equal(req.authenticatedUser, user);
  assert.equal(nextCalled, true);
});
