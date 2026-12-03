import test from "node:test";
import assert from "node:assert/strict";
import { createLicenseService } from "../services/license.service.js";

const org = "507f1f77bcf86cd799439011";
const other = "507f1f77bcf86cd799439099";
const professionalId = "507f1f77bcf86cd799439012";
const licenseId = "507f1f77bcf86cd799439013";
const actor = "507f1f77bcf86cd799439014";
const fixedNow = () => new Date("2026-01-01T10:00:00Z");
const license = (overrides = {}) => ({
  _id: licenseId, organization: org, professional: professionalId, licenseType: "CPA", licenseNumber: "CPA-1", issuingAuthority: "Board", jurisdiction: "CA",
  issueDate: new Date("2020-01-01T00:00:00Z"), expiryDate: new Date("2026-12-31T00:00:00Z"), status: "ACTIVE", renewals: [], createdBy: actor, updatedBy: actor,
  createdAt: fixedNow(), updatedAt: fixedNow(), ...overrides,
});

function harness({ record = license(), professional = { _id: professionalId, firstName: "Ada", lastName: "Lovelace", status: "ACTIVE" }, licenseOverrides = {}, professionalOverrides = {} } = {}) {
  const captured = { find: [], findOne: [], updates: [] };
  const models = {
    licenseModel: {
      async create(data) { captured.create = data; return license(data); },
      find(filter) {
        captured.find.push(filter);
        const records = record && record.organization === filter.organization ? [record] : [];
        return { sort(spec) { captured.sort = spec; return this; }, skip(value) { captured.skip = value; return this; }, limit(value) { captured.limit = value; return Promise.resolve(records); } };
      },
      async countDocuments(filter) { captured.count = filter; return record && record.organization === filter.organization ? 1 : 0; },
      async findOne(filter) { captured.findOne.push(filter); return record && String(record._id) === String(filter._id) && String(record.organization) === String(filter.organization) ? record : null; },
      async findOneAndUpdate(filter, update, options) {
        captured.updates.push({ filter, update, options });
        if (!record || String(record._id) !== String(filter._id) || String(record.organization) !== String(filter.organization)) return null;
        if (filter.expiryDate && record.expiryDate.getTime() !== filter.expiryDate.getTime()) return null;
        if (filter.status === "ACTIVE" && record.status !== "ACTIVE") return null;
        if (filter.status?.$ne === "INACTIVE" && record.status === "INACTIVE") return null;
        Object.assign(record, update.$set);
        if (update.$push?.renewals) record.renewals.push(update.$push.renewals);
        return record;
      },
      ...licenseOverrides,
    },
    professionalModel: {
      async findOne(filter) { captured.professionalFilter = filter; return professional && String(professional._id) === String(filter._id) && String(filter.organization) === org ? professional : null; },
      async find(filter) { captured.professionalListFilter = filter; return professional ? [professional] : []; },
      ...professionalOverrides,
    },
  };
  return { ...models, captured, record, service: createLicenseService({ ...models, now: fixedNow }) };
}

const createBody = { professionalId, licenseType: " CPA ", licenseNumber: " cpa-1 ", issuingAuthority: "Board", jurisdiction: " ca ", issueDate: "2020-01-01", expiryDate: "2026-12-31" };

test("create derives tenant and actor, requires an active same-tenant professional, and maps duplicate conflicts", async () => {
  const h = harness();
  const result = await h.service.create({ organizationId: org, actorId: actor, body: createBody });
  assert.equal(h.captured.professionalFilter.organization, org);
  assert.equal(h.captured.create.organization, org);
  assert.equal(h.captured.create.createdBy, actor);
  assert.equal(result.license.licenseNumber, "CPA-1");
  const foreign = harness({ professional: null });
  await assert.rejects(foreign.service.create({ organizationId: org, actorId: actor, body: createBody }), { status: 404, code: "PROFESSIONAL_NOT_FOUND" });
  const inactive = harness({ professional: { _id: professionalId, status: "INACTIVE" } });
  await assert.rejects(inactive.service.create({ organizationId: org, actorId: actor, body: createBody }), { status: 409, code: "PROFESSIONAL_INACTIVE" });
  const duplicate = harness({ licenseOverrides: { async create() { throw Object.assign(new Error("duplicate"), { code: 11000, keyPattern: { organization: 1, jurisdiction: 1, licenseType: 1, licenseNumber: 1 } }); } } });
  await assert.rejects(duplicate.service.create({ organizationId: org, actorId: actor, body: createBody }), { status: 409, code: "LICENSE_ALREADY_EXISTS" });
  const duplicateUpdate = harness({ licenseOverrides: { async findOneAndUpdate() { throw Object.assign(new Error("duplicate"), { code: 11000, keyPattern: { organization: 1, jurisdiction: 1, licenseType: 1, licenseNumber: 1 } }); } } });
  await assert.rejects(duplicateUpdate.service.update({ organizationId: org, actorId: actor, licenseId, body: { licenseNumber: "CPA-2" } }), { status: 409, code: "LICENSE_ALREADY_EXISTS" });
});

test("list applies tenant, default status, expiry range and safe professional lookup", async () => {
  const h = harness();
  const result = await h.service.list({ organizationId: org, query: { expiryState: "DUE_SOON" } });
  assert.equal(h.captured.find[0].organization, org);
  assert.deepEqual(h.captured.find[0].status, { $ne: "INACTIVE" });
  assert.deepEqual(h.captured.find[0].expiryDate, { $gte: new Date("2026-01-01T00:00:00Z"), $lte: new Date("2026-01-31T00:00:00Z") });
  assert.equal(h.captured.professionalListFilter.organization, org);
  assert.deepEqual(result.licenses[0].professional, { id: professionalId, firstName: "Ada", lastName: "Lovelace" });
  assert.equal(result.licenses[0].expiryState, "VALID");
});

test("get, update, renewal and archive always include tenant; foreign IDs are 404", async () => {
  const h = harness();
  const returned = await h.service.get({ organizationId: org, licenseId });
  assert.equal(returned.license.id, licenseId);
  assert.deepEqual(h.captured.findOne[0], { _id: licenseId, organization: org });
  await assert.rejects(h.service.get({ organizationId: other, licenseId }), { status: 404, code: "LICENSE_NOT_FOUND" });
  await assert.rejects(h.service.update({ organizationId: other, actorId: actor, licenseId, body: { licenseType: "Changed" } }), { status: 404, code: "LICENSE_NOT_FOUND" });
  await assert.rejects(h.service.renew({ organizationId: other, actorId: actor, licenseId, body: { newExpiryDate: "2027-01-01" } }), { status: 404, code: "LICENSE_NOT_FOUND" });
  await assert.rejects(h.service.archive({ organizationId: other, actorId: actor, licenseId }), { status: 404, code: "LICENSE_NOT_FOUND" });
  assert.ok(h.captured.updates.every(({ filter }) => filter.organization === other));
});

test("archived license PATCH is rejected and active update includes a concurrent-archive guard", async () => {
  const archived = harness({ record: license({ status: "INACTIVE" }) });
  await assert.rejects(
    archived.service.update({ organizationId: org, actorId: actor, licenseId, body: { licenseType: "Changed" } }),
    { status: 409, code: "LICENSE_INACTIVE" },
  );
  assert.equal(archived.captured.updates.length, 0);

  const active = harness();
  await active.service.update({ organizationId: org, actorId: actor, licenseId, body: { licenseType: "Changed" } });
  assert.deepEqual(active.captured.updates[0].filter.status, { $ne: "INACTIVE" });
});

test("renewal appends actor history, resets status, rejects stale/archived/invalid renewals", async () => {
  const pending = license({ status: "PENDING_RENEWAL" });
  const originalExpiry = pending.expiryDate;
  const h = harness({ record: pending });
  const result = await h.service.renew({ organizationId: org, actorId: actor, licenseId, body: { newExpiryDate: "2027-01-01", notes: "renewed" } });
  assert.equal(result.license.status, "ACTIVE");
  assert.equal(result.license.renewals.length, 1);
  assert.equal(result.license.renewals[0].renewedBy, actor);
  assert.equal(h.captured.updates[0].filter.expiryDate, originalExpiry);
  await assert.rejects(h.service.renew({ organizationId: org, actorId: actor, licenseId, body: { newExpiryDate: "2026-12-31" } }), { status: 400, code: "INVALID_RENEWAL_DATE" });
  const inactive = harness({ record: license({ status: "INACTIVE" }) });
  await assert.rejects(inactive.service.renew({ organizationId: org, actorId: actor, licenseId, body: { newExpiryDate: "2027-01-01" } }), { status: 409, code: "LICENSE_INACTIVE" });
  const concurrent = harness({ licenseOverrides: { async findOneAndUpdate() { return null; } } });
  await assert.rejects(concurrent.service.renew({ organizationId: org, actorId: actor, licenseId, body: { newExpiryDate: "2027-01-01" } }), { status: 409, code: "LICENSE_CHANGED" });
});

test("archive is idempotent and keeps the record", async () => {
  const record = license({ status: "INACTIVE" });
  const h = harness({ record, licenseOverrides: { async findOneAndUpdate() { return null; } } });
  const result = await h.service.archive({ organizationId: org, actorId: actor, licenseId });
  assert.equal(result.license.status, "INACTIVE");
  assert.deepEqual(h.captured.findOne[0], { _id: licenseId, organization: org });
});
