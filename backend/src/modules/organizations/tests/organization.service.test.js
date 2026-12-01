import test from "node:test";
import assert from "node:assert/strict";
import { createOrganizationService } from "../services/organization.service.js";

function createModels(overrides = {}) {
  const organizations = [];
  const memberships = [];
  let organizationSequence = 0;
  let membershipSequence = 0;

  const organizationModel = {
    async findOne(query) {
      if (query.createdBy) return organizations.find((entry) => entry.createdBy === query.createdBy) ?? null;
      return organizations.find((entry) => String(entry._id) === String(query._id) && (!query.status || entry.status === query.status)) ?? null;
    },
    async create(data) {
      const created = { _id: `org-${++organizationSequence}`, ...data, createdAt: new Date("2026-12-01T00:00:00Z") };
      organizations.push(created);
      return created;
    },
    async updateOne(query, update) {
      const organization = organizations.find((entry) => String(entry._id) === String(query._id) && (!query.status || entry.status === query.status));
      if (!organization) return { matchedCount: 0 };
      Object.assign(organization, update.$set);
      return { matchedCount: 1 };
    },
    async deleteOne(query) {
      const index = organizations.findIndex((entry) => String(entry._id) === String(query._id) && String(entry.createdBy) === String(query.createdBy));
      if (index >= 0) organizations.splice(index, 1);
      return { deletedCount: index >= 0 ? 1 : 0 };
    },
    ...overrides.organizationModel,
  };

  const membershipModel = {
    async findOne(query) {
      if (query._id) {
        return memberships.find((entry) => String(entry._id) === String(query._id) && String(entry.user) === String(query.user)) ?? null;
      }
      return memberships.find((entry) => String(entry.user) === String(query.user) && entry.status === query.status) ?? null;
    },
    async create(data) {
      const created = { _id: `membership-${++membershipSequence}`, ...data };
      memberships.push(created);
      return created;
    },
    async updateOne(query, update) {
      const membership = memberships.find((entry) => String(entry._id) === String(query._id) && entry.status === query.status);
      if (!membership) return { matchedCount: 0 };
      Object.assign(membership, update.$set);
      return { matchedCount: 1 };
    },
    async deleteOne(query) {
      const index = memberships.findIndex((entry) => String(entry._id) === String(query._id) && String(entry.user) === String(query.user));
      if (index >= 0) memberships.splice(index, 1);
      return { deletedCount: index >= 0 ? 1 : 0 };
    },
    ...overrides.membershipModel,
  };

  return { organizationModel, membershipModel, organizations, memberships };
}

test("creation normalizes organization data and assigns the session user ORG_ADMIN", async () => {
  const models = createModels();
  const service = createOrganizationService(models);

  const result = await service.createForUser("session-user-1", {
    name: "  Northstar   Health ",
    industry: " Healthcare ",
  });

  assert.deepEqual(result.organization, {
    id: "org-1",
    name: "Northstar Health",
    slug: "northstar-health",
    industry: "Healthcare",
    status: "ACTIVE",
    createdAt: new Date("2026-12-01T00:00:00Z"),
  });
  assert.equal(result.membership.role, "ORG_ADMIN");
  assert.equal(result.membership.status, "ACTIVE");
  assert.equal(models.organizations[0].createdBy, "session-user-1");
  assert.equal(models.memberships[0].user, "session-user-1");
  assert.equal(models.memberships[0].organization, "org-1");
});

test("invalid organization input does not create records or accept trusted identity/role fields", async () => {
  const models = createModels();
  const service = createOrganizationService(models);

  await assert.rejects(service.createForUser("session-user-1", { name: "  " }), { status: 400 });
  await assert.rejects(service.createForUser("session-user-1", {
    name: "Northstar",
    userId: "spoofed-user",
    createdBy: "spoofed-user",
    role: "PLATFORM_SUPER_ADMIN",
  }), { status: 400 });
  assert.equal(models.organizations.length, 0);
  assert.equal(models.memberships.length, 0);
});

test("duplicate slug and creator indexes return safe conflict errors", async () => {
  for (const [keyPattern, expectedCode] of [
    [{ slug: 1 }, "SLUG_TAKEN"],
    [{ createdBy: 1 }, "ORGANIZATION_ALREADY_EXISTS"],
  ]) {
    const models = createModels({
      organizationModel: {
        async create() { throw Object.assign(new Error("duplicate"), { code: 11000, keyPattern }); },
      },
    });
    await assert.rejects(
      createOrganizationService(models).createForUser("session-user-1", { name: "Northstar" }),
      (error) => error.status === 409 && error.code === expectedCode,
    );
  }
});

test("duplicate membership failure compensates by deleting the provisioning organization", async () => {
  const models = createModels({
    membershipModel: {
      async create() {
        throw Object.assign(new Error("duplicate"), {
          code: 11000,
          keyPattern: { user: 1, organization: 1 },
        });
      },
    },
  });

  await assert.rejects(
    createOrganizationService(models).createForUser("session-user-1", { name: "Northstar" }),
    (error) => error.status === 409 && error.code === "MEMBERSHIP_EXISTS",
  );
  assert.equal(models.organizations.length, 0);
  assert.equal(models.memberships.length, 0);
});

test("membership insertion failure compensates organization insertion", async () => {
  const models = createModels({
    membershipModel: {
      async create() { throw new Error("membership unavailable"); },
    },
  });

  await assert.rejects(
    createOrganizationService(models).createForUser("session-user-1", { name: "Northstar" }),
    /membership unavailable/,
  );
  assert.equal(models.organizations.length, 0);
});

test("failed membership cleanup retains the organization instead of orphaning a membership", async () => {
  const models = createModels({
    membershipModel: {
      async create(data) {
        const membership = { _id: "membership-retained", ...data };
        models.memberships.push(membership);
        return membership;
      },
      async updateOne() { return { matchedCount: 0 }; },
      async deleteOne() { return { deletedCount: 0 }; },
    },
  });

  await assert.rejects(
    createOrganizationService(models).createForUser("session-user-1", { name: "Northstar" }),
    (error) => error.status === 500 && /requires cleanup/.test(error.message),
  );
  assert.equal(models.organizations.length, 1);
  assert.equal(models.memberships.length, 1);
});

test("current organization lookup returns the member-safe view or explicit empty state", async () => {
  const organization = {
    _id: "org-1", name: "Northstar Health", slug: "northstar-health", industry: null,
    status: "ACTIVE", createdAt: new Date("2026-12-01T00:00:00Z"), createdBy: "private-user-id",
  };
  const membership = {
    _id: "membership-1", user: "session-user-1", organization: "org-1", role: "ORG_ADMIN",
    status: "ACTIVE", joinedAt: new Date("2026-12-01T00:00:00Z"),
  };
  const models = createModels({
    organizationModel: { async findOne() { return organization; } },
    membershipModel: { async findOne() { return membership; } },
  });
  const service = createOrganizationService(models);

  const result = await service.getCurrentForUser("session-user-1");
  assert.equal(result.organization.name, "Northstar Health");
  assert.equal(result.membership.role, "ORG_ADMIN");
  assert.equal(JSON.stringify(result).includes("private-user-id"), false);

  const empty = await createOrganizationService(createModels()).getCurrentForUser("session-user-2");
  assert.deepEqual(empty, { organization: null, membership: null });
});
