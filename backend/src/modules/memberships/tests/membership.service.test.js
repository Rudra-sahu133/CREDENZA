import test from "node:test";
import assert from "node:assert/strict";
import { createMembershipService } from "../services/membership.service.js";

const ORG = "507f1f77bcf86cd799439011";
const now = () => new Date();

function fixture(initial) {
  const members = initial.map((member) => ({ ...member }));
  let lock;
  const organizationModel = {
    async findOneAndUpdate(_filter, update) {
      if (lock && lock.expiresAt > now()) return null;
      lock = update.$set.membershipMutationLock ?? { token: null, expiresAt: null };
      return { _id: ORG };
    },
    async exists(filter) { return lock?.token === filter["membershipMutationLock.token"] && lock.expiresAt > filter["membershipMutationLock.expiresAt"].$gt; },
    async updateOne(filter, update) {
      if (lock?.token !== filter["membershipMutationLock.token"]) return { matchedCount: 0 };
      lock = update.$set.membershipMutationLock;
      return { matchedCount: 1 };
    },
  };
  const membershipModel = {
    async findOne(filter) { return members.find((member) => Object.entries(filter).every(([key, value]) => String(member[key]) === String(value))) ?? null; },
    async countDocuments(filter) { return members.filter((member) => Object.entries(filter).every(([key, value]) => member[key] === value)).length; },
    async updateOne(filter, update) {
      const member = members.find((entry) => Object.entries(filter).every(([key, value]) => String(entry[key]) === String(value)));
      if (!member) return { matchedCount: 0 };
      Object.assign(member, update.$set);
      return { matchedCount: 1 };
    },
    find() { return { populate() { return this; }, sort: async () => members }; },
  };
  return { service: createMembershipService({ membershipModel, organizationModel }), members };
}

const admin = (id) => ({ _id: id, organization: ORG, role: "ORG_ADMIN", status: "ACTIVE" });

test("a single active ORG_ADMIN cannot be demoted or deactivated", async () => {
  const f = fixture([admin("admin-1")]);
  await assert.rejects(f.service.updateRole({ organizationId: ORG, membershipId: "admin-1", role: "STAFF" }), { status: 409, code: "LAST_ORG_ADMIN" });
  await assert.rejects(f.service.updateStatus({ organizationId: ORG, membershipId: "admin-1", status: "INACTIVE" }), { status: 409, code: "LAST_ORG_ADMIN" });
  assert.equal(f.members[0].role, "ORG_ADMIN");
  assert.equal(f.members[0].status, "ACTIVE");
});

test("the database-backed organization lock serializes concurrent demotions", async () => {
  const f = fixture([admin("admin-1"), admin("admin-2")]);
  const outcomes = await Promise.allSettled([
    f.service.updateRole({ organizationId: ORG, membershipId: "admin-1", role: "STAFF" }),
    f.service.updateStatus({ organizationId: ORG, membershipId: "admin-2", status: "INACTIVE" }),
  ]);
  assert.equal(outcomes.filter((outcome) => outcome.status === "fulfilled").length, 1);
  assert.equal(outcomes.filter((outcome) => outcome.status === "rejected" && outcome.reason.code === "LAST_ORG_ADMIN").length, 1);
  assert.equal(f.members.filter((member) => member.role === "ORG_ADMIN" && member.status === "ACTIVE").length, 1);
});

test("membership changes are scoped to the current organization", async () => {
  const f = fixture([{ ...admin("member-other-org"), organization: "507f1f77bcf86cd799439099" }]);
  await assert.rejects(f.service.updateStatus({ organizationId: ORG, membershipId: "member-other-org", status: "INACTIVE" }), { status: 404 });
});

test("non-admin members cannot pass the organization-admin middleware", async () => {
  const { requireOrganizationAdmin } = await import("../../../middleware/require-organization-membership.js");
  let forwarded;
  requireOrganizationAdmin({ organizationMembership: { role: "OPERATIONS" } }, {}, (error) => { forwarded = error; });
  assert.equal(forwarded.status, 403);
  assert.equal(forwarded.code, "ORG_ADMIN_REQUIRED");
});
