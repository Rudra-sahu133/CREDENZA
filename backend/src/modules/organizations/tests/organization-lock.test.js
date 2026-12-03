import test from "node:test";
import assert from "node:assert/strict";
import { withOrganizationMutationLock } from "../services/organization-lock.service.js";

test("database-backed organization mutation lock serializes work and releases its lease", async () => {
  let storedLock = null;
  const organizationModel = {
    async findOneAndUpdate(_filter, update) {
      if (storedLock && storedLock.expiresAt > new Date()) return null;
      storedLock = update.$set.membershipMutationLock ?? { token: null, expiresAt: null };
      return { _id: "org-1" };
    },
    async exists(filter) { return storedLock?.token === filter["membershipMutationLock.token"] && storedLock.expiresAt > filter["membershipMutationLock.expiresAt"].$gt; },
    async updateOne(filter, update) {
      if (storedLock?.token !== filter["membershipMutationLock.token"]) return { matchedCount: 0 };
      storedLock = update.$set.membershipMutationLock ?? { token: null, expiresAt: null };
      return { matchedCount: 1 };
    },
  };
  let active = 0;
  let peak = 0;
  await Promise.all([1, 2].map(() => withOrganizationMutationLock(organizationModel, "org-1", async ({ assertOwned }) => {
    active += 1;
    peak = Math.max(peak, active);
    await assertOwned();
    await new Promise((resolve) => setTimeout(resolve, 30));
    active -= 1;
  })));
  assert.equal(peak, 1);
  assert.equal(storedLock.token, null);
});

test("an expired database lease can be acquired by a later request", async () => {
  let storedLock = { token: "expired", expiresAt: new Date(0) };
  const organizationModel = {
    async findOneAndUpdate(_filter, update) { storedLock = update.$set.membershipMutationLock; return { _id: "org-1" }; },
    async exists(filter) { return storedLock.token === filter["membershipMutationLock.token"]; },
    async updateOne(filter, update) { if (storedLock.token === filter["membershipMutationLock.token"]) storedLock = update.$set.membershipMutationLock ?? { token: null, expiresAt: null }; return { matchedCount: 1 }; },
  };
  const result = await withOrganizationMutationLock(organizationModel, "org-1", async () => "acquired");
  assert.equal(result, "acquired");
  assert.equal(storedLock.token, null);
});
