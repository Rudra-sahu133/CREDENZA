import test from "node:test";
import assert from "node:assert/strict";
import { createProfessionalService } from "../services/professional.service.js";

function createHarness(overrides = {}) {
  const records = [
    { _id: "active-1", organization: "org-1", firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", employeeId: "EMP-1", profession: "CPA", status: "ACTIVE", createdAt: new Date("2026-01-01"), updatedAt: new Date("2026-01-01") },
    { _id: "inactive-1", organization: "org-1", firstName: "Grace", lastName: "Hopper", employeeId: "EMP-2", profession: "ATTORNEY", status: "INACTIVE", createdAt: new Date("2026-01-02"), updatedAt: new Date("2026-01-02") },
    { _id: "foreign-1", organization: "org-2", firstName: "Other", lastName: "Tenant", status: "ACTIVE", createdAt: new Date("2026-01-03"), updatedAt: new Date("2026-01-03") },
  ];
  const captured = { filters: [], updates: [] };
  const model = {
    find(filter) {
      captured.filters.push(filter);
      const found = matchingRecords(records, filter);
      let offset = 0;
      let limit = found.length;
      return {
        sort(spec) { captured.sort = spec; return this; },
        skip(value) { offset = value; return this; },
        limit(value) { limit = value; return Promise.resolve(found.slice(offset, offset + limit)); },
      };
    },
    async countDocuments(filter) { captured.countFilter = filter; return matchingRecords(records, filter).length; },
    async findOne(filter) { captured.getFilter = filter; return records.find((record) => matches(record, filter)) ?? null; },
    async create(input) {
      captured.createInput = input;
      const created = { _id: "created-1", ...input, createdAt: new Date(), updatedAt: new Date() };
      records.push(created);
      return created;
    },
    async findOneAndUpdate(filter, update, options) {
      captured.updateFilter = filter;
      captured.update = update;
      captured.options = options;
      const record = records.find((candidate) => matches(candidate, filter));
      if (record) Object.assign(record, update.$set);
      return record ?? null;
    },
    ...overrides,
  };
  return { records, captured, service: createProfessionalService({ professionalModel: model }) };
}

function matches(record, filter) {
  return Object.entries(filter).every(([key, value]) => {
    if (key === "$or") return value.some((condition) => Object.entries(condition).some(([field, regex]) => regex.test(record[field] ?? "")));
    if (value instanceof RegExp) return value.test(record[key] ?? "");
    return record[key] === value;
  });
}

function matchingRecords(records, filter) { return records.filter((record) => matches(record, filter)); }

test("list defaults to active and scopes query, count, sort, and pagination to the organization", async () => {
  const { service, captured } = createHarness();
  const result = await service.list({ organizationId: "org-1", query: { q: null, status: "ACTIVE", page: 1, limit: 20, sortBy: "createdAt", sortOrder: "desc" } });
  assert.deepEqual(result.professionals.map((entry) => entry.id), ["active-1"]);
  assert.deepEqual(result.pagination, { page: 1, limit: 20, total: 1, totalPages: 1 });
  assert.equal(captured.filters[0].organization, "org-1");
  assert.equal(captured.countFilter.organization, "org-1");
  assert.deepEqual(captured.sort, { createdAt: -1, _id: 1 });
});

test("list supports explicit archived/all filters and escapes search input", async () => {
  const { service, captured } = createHarness();
  const inactive = await service.list({ organizationId: "org-1", query: { q: "[", status: "INACTIVE", page: 1, limit: 20, sortBy: "lastName", sortOrder: "asc" } });
  assert.deepEqual(inactive.professionals, []);
  assert.equal(captured.filters[0].status, "INACTIVE");
  assert.doesNotThrow(() => captured.filters[0].$or[0].firstName.test("anything"));

  const all = await service.list({ organizationId: "org-1", query: { q: null, status: "ALL", page: 1, limit: 20, sortBy: "status", sortOrder: "asc" } });
  assert.deepEqual(all.professionals.map((entry) => entry.id), ["active-1", "inactive-1"]);
  assert.equal(Object.hasOwn(captured.filters[1], "status"), false);
});

test("profession filter is organization scoped and profession is included in the view", async () => {
  const { service, captured } = createHarness();
  const result = await service.list({ organizationId: "org-1", query: { q: null, status: "ALL", profession: "CPA", page: 1, limit: 20, sortBy: "createdAt", sortOrder: "desc" } });
  assert.deepEqual(result.professionals.map((entry) => entry.profession), ["CPA"]);
  assert.equal(captured.filters[0].organization, "org-1");
  assert.equal(captured.filters[0].profession, "CPA");
});

test("get, update, archive and list cannot access another organization's professional", async () => {
  const { service, captured } = createHarness();
  await assert.rejects(service.get({ organizationId: "org-1", professionalId: "foreign-1" }), { status: 404, code: "PROFESSIONAL_NOT_FOUND" });
  await assert.rejects(service.update({ organizationId: "org-1", actorId: "user-1", professionalId: "foreign-1", body: { firstName: "Changed" } }), { status: 404, code: "PROFESSIONAL_NOT_FOUND" });
  await assert.rejects(service.archive({ organizationId: "org-1", actorId: "user-1", professionalId: "foreign-1" }), { status: 404, code: "PROFESSIONAL_NOT_FOUND" });
  await service.list({ organizationId: "org-1", query: { q: null, status: "ACTIVE", page: 1, limit: 20, sortBy: "createdAt", sortOrder: "desc" } });
  assert.deepEqual(captured.getFilter, { _id: "foreign-1", organization: "org-1" });
  assert.deepEqual(captured.updateFilter, { _id: "foreign-1", organization: "org-1", status: "ACTIVE" });
  assert.deepEqual(captured.filters[0], { organization: "org-1", status: "ACTIVE" });
});

test("create derives tenant and actor values from trusted arguments and never accepts them from body", async () => {
  const { service, captured } = createHarness();
  const result = await service.create({ organizationId: "org-1", actorId: "user-1", body: { firstName: " Ada ", lastName: "Lovelace", employeeId: " emp-7 " } });
  assert.equal(result.professional.employeeId, "EMP-7");
  assert.equal(captured.createInput.organization, "org-1");
  assert.equal(captured.createInput.createdBy, "user-1");
  assert.equal(captured.createInput.updatedBy, "user-1");
  await assert.rejects(service.create({ organizationId: "org-1", actorId: "user-1", body: { firstName: "Ada", lastName: "Lovelace", organization: "org-2" } }), { status: 400 });
});

test("duplicate employeeId key errors become HTTP 409 safe conflicts on create and update", async () => {
  const duplicate = Object.assign(new Error("duplicate key"), { code: 11000, keyPattern: { organization: 1, employeeId: 1 } });
  const createHarnessWithDuplicate = createHarness({ async create() { throw duplicate; } });
  await assert.rejects(createHarnessWithDuplicate.service.create({ organizationId: "org-1", actorId: "user-1", body: { firstName: "Ada", lastName: "Lovelace" } }), { status: 409, code: "EMPLOYEE_ID_TAKEN" });

  const updateHarness = createHarness({ async findOneAndUpdate() { throw duplicate; } });
  await assert.rejects(updateHarness.service.update({ organizationId: "org-1", actorId: "user-1", professionalId: "active-1", body: { employeeId: "EMP-1" } }), { status: 409, code: "EMPLOYEE_ID_TAKEN" });
});

test("update writes only organization-scoped allowed fields and updates actor", async () => {
  const { service, captured } = createHarness();
  const result = await service.update({ organizationId: "org-1", actorId: "user-2", professionalId: "active-1", body: { firstName: "Ada Updated" } });
  assert.equal(result.professional.firstName, "Ada Updated");
  assert.deepEqual(captured.updateFilter, { _id: "active-1", organization: "org-1" });
  assert.deepEqual(captured.update.$set, { firstName: "Ada Updated", updatedBy: "user-2" });
  assert.equal(captured.options.runValidators, true);
});

test("archive is idempotent, retains the record, and scopes active/inactive reads to the organization", async () => {
  const { service, records, captured } = createHarness();
  const archived = await service.archive({ organizationId: "org-1", actorId: "admin-1", professionalId: "active-1" });
  assert.equal(archived.professional.status, "INACTIVE");
  assert.deepEqual(captured.updateFilter, { _id: "active-1", organization: "org-1", status: "ACTIVE" });
  assert.ok(records.some((record) => record._id === "active-1"));
  assert.equal((await service.archive({ organizationId: "org-1", actorId: "admin-1", professionalId: "inactive-1" })).professional.status, "INACTIVE");
  await assert.rejects(service.archive({ organizationId: "org-1", actorId: "admin-1", professionalId: "foreign-1" }), { status: 404 });
});

test("restore is idempotent, tenant scoped, and maps employee ID conflicts", async () => {
  const { service, records, captured } = createHarness();
  const restored = await service.restore({ organizationId: "org-1", actorId: "admin-1", professionalId: "inactive-1" });
  assert.equal(restored.professional.status, "ACTIVE");
  assert.deepEqual(captured.updateFilter, { _id: "inactive-1", organization: "org-1", status: "INACTIVE" });
  assert.equal(captured.update.$set.updatedBy, "admin-1");
  assert.equal((await service.restore({ organizationId: "org-1", actorId: "admin-1", professionalId: "inactive-1" })).professional.status, "ACTIVE");
  await assert.rejects(service.restore({ organizationId: "org-1", actorId: "admin-1", professionalId: "foreign-1" }), { status: 404 });
  await assert.rejects(service.restore({ organizationId: "org-1", actorId: "admin-1", professionalId: "missing-1" }), { status: 404 });

  const duplicate = Object.assign(new Error("duplicate key"), { code: 11000, keyPattern: { organization: 1, employeeId: 1 } });
  const duplicateHarness = createHarness({ async findOneAndUpdate() { throw duplicate; } });
  await assert.rejects(duplicateHarness.service.restore({ organizationId: "org-1", actorId: "admin-1", professionalId: "inactive-1" }), { status: 409, code: "EMPLOYEE_ID_TAKEN" });
  assert.ok(records.some((record) => record._id === "inactive-1"));
});
