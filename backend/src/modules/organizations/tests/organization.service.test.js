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
    async find(query) {
      const ids = query._id?.$in?.map(String) ?? [];
      return organizations.filter((entry) => ids.includes(String(entry._id)) && (!query.status || entry.status === query.status));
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
      return memberships.find((entry) => String(entry.user) === String(query.user) && (!query.status || entry.status === query.status) && (!query.organization || String(entry.organization) === String(query.organization))) ?? null;
    },
    find(query) {
      const results = memberships.filter((entry) => String(entry.user) === String(query.user) && entry.status === query.status);
      return {
        limit: async (count) => results.slice(0, count),
        then: (resolve, reject) => Promise.resolve(results).then(resolve, reject),
      };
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

  const result = await service.getCurrentForUser("session-user-1", "org-1");
  assert.equal(result.organization.name, "Northstar Health");
  assert.equal(result.membership.role, "ORG_ADMIN");
  assert.equal(JSON.stringify(result).includes("private-user-id"), false);

  const empty = await createOrganizationService(createModels()).getCurrentForUser("session-user-2");
  assert.deepEqual(empty, { organization: null, membership: null });
});

test("current organization lookup requires server context when a user belongs to multiple organizations", async () => {
  const models = createModels({
    membershipModel: {
      find() { return { limit: async () => [{ organization: "org-1" }, { organization: "org-2" }] }; },
    },
  });
  await assert.rejects(createOrganizationService(models).getCurrentForUser("session-user-1"), {
    status: 409,
    code: "ACTIVE_ORGANIZATION_REQUIRED",
  });
});

test("organization choices include only active organizations and each user's actual membership role", async () => {
  const models = createModels();
  models.organizations.push(
    { _id: "org-1", name: "Northstar", slug: "northstar", status: "ACTIVE" },
    { _id: "org-2", name: "Juniper", slug: "juniper", status: "ACTIVE" },
    { _id: "org-3", name: "Archived", slug: "archived", status: "INACTIVE" },
  );
  models.memberships.push(
    { _id: "membership-1", user: "user-1", organization: "org-1", role: "ORG_ADMIN", status: "ACTIVE" },
    { _id: "membership-2", user: "user-1", organization: "org-2", role: "OPERATIONS", status: "ACTIVE" },
    { _id: "membership-3", user: "user-1", organization: "org-3", role: "STAFF", status: "ACTIVE" },
    { _id: "membership-other", user: "user-2", organization: "org-1", role: "STAFF", status: "ACTIVE" },
  );

  const result = await createOrganizationService(models).listAvailableForUser("user-1");
  assert.deepEqual(result.choices.map(({ organization, membership }) => [organization.id, membership.role]), [
    ["org-1", "ORG_ADMIN"],
    ["org-2", "OPERATIONS"],
  ]);
  assert.equal(JSON.stringify(result).includes("user-1"), false);
});

test("active organization selection verifies an active membership for the requesting user", async () => {
  const models = createModels();
  models.organizations.push({ _id: "org-1", name: "Northstar", slug: "northstar", status: "ACTIVE" });
  models.memberships.push({ _id: "membership-1", user: "user-1", organization: "org-1", role: "OPERATIONS", status: "ACTIVE" });
  const service = createOrganizationService(models);

  const selected = await service.selectActiveForUser("user-1", "org-1");
  assert.equal(selected.organization.name, "Northstar");
  assert.equal(selected.membership.role, "OPERATIONS");
  await assert.rejects(service.selectActiveForUser("user-2", "org-1"), {
    status: 403,
    code: "ORGANIZATION_ACCESS_DENIED",
  });
});

test("an inactive membership is neither treated as a new user nor allowed to create another organization", async () => {
  const models = createModels();
  models.memberships.push({ _id: "membership-old", user: "user-1", organization: "org-old", role: "STAFF", status: "INACTIVE" });
  const service = createOrganizationService(models);

  await assert.rejects(service.getCurrentForUser("user-1"), { code: "ORGANIZATION_MEMBERSHIP_INACTIVE", status: 403 });
  await assert.rejects(service.createForUser("user-1", { name: "New Org" }), { code: "ORGANIZATION_MEMBERSHIP_EXISTS", status: 409 });
  assert.equal(models.organizations.length, 0);
});
