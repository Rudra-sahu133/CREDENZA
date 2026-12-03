import test from "node:test";
import assert from "node:assert/strict";
import { createCertificateService } from "../services/certificate.service.js";

const org = "507f1f77bcf86cd799439011";
const other = "507f1f77bcf86cd799439099";
const pro = "507f1f77bcf86cd799439012";
const certId = "507f1f77bcf86cd799439013";
const actor = "507f1f77bcf86cd799439014";
const now = () => new Date("2026-01-01T12:00:00Z");
const record = (overrides = {}) => ({ _id: certId, organization: org, professional: pro, certificateName: "First Aid", certificateNumber: "FA-1", issuingOrganization: "Safety Board", issueDate: new Date("2024-01-01T00:00:00Z"), expiryDate: new Date("2026-01-31T00:00:00Z"), description: null, status: "ACTIVE", createdBy: actor, updatedBy: actor, createdAt: now(), updatedAt: now(), ...overrides });
const matches = (recordValue, filter) => Object.entries(filter).every(([key, value]) => {
  if (key === "$or") return value.some((clause) => Object.entries(clause).some(([field, regex]) => regex.test(recordValue[field] ?? "")));
  if (key === "expiryDate" && value && typeof value === "object" && !(value instanceof Date)) {
    const date = recordValue.expiryDate;
    return Boolean(date && (!value.$gte || date >= value.$gte) && (!value.$lt || date < value.$lt));
  }
  if (key === "expiryDate" && value === null) return recordValue.expiryDate == null;
  return String(recordValue[key] ?? "") === String(value ?? "");
});

function harness({ initial = [record()], professionalRecords = [{ _id: pro, organization: org, firstName: "Ada", lastName: "Lovelace" }], modelOverrides = {} } = {}) {
  const records = initial;
  const captured = { find: [], findOne: [], updates: [] };
  const certificateModel = {
    async create(input) { captured.create = input; const item = record({ ...input, _id: certId }); records.push(item); return item; },
    find(filter) {
      captured.find.push(filter);
      const found = records.filter((item) => matches(item, filter));
      let offset = 0; let limit = found.length; let sortSpec;
      return { sort(value) { sortSpec = value; captured.sort = value; return this; }, skip(value) { offset = value; captured.skip = value; return this; }, limit(value) { limit = value; captured.limit = value; if (sortSpec) found.sort((a, b) => String(a[Object.keys(sortSpec)[0]]).localeCompare(String(b[Object.keys(sortSpec)[0]])) * sortSpec[Object.keys(sortSpec)[0]]); return Promise.resolve(found.slice(offset, offset + limit)); } };
    },
    async countDocuments(filter) { captured.countFilter = filter; return records.filter((item) => matches(item, filter)).length; },
    async findOne(filter) { captured.findOne.push(filter); return records.find((item) => String(item._id) === String(filter._id) && String(item.organization) === String(filter.organization)) ?? null; },
    async findOneAndUpdate(filter, update) {
      captured.updates.push({ filter, update });
      const item = records.find((candidate) => String(candidate._id) === String(filter._id) && String(candidate.organization) === String(filter.organization) && (filter.status?.$ne !== "INACTIVE" || candidate.status !== "INACTIVE"));
      if (!item) return null;
      Object.assign(item, update.$set);
      return item;
    },
    ...modelOverrides,
  };
  const professionalModel = {
    async findOne(filter) { captured.professionalFindOne = filter; return professionalRecords.find((item) => String(item._id) === String(filter._id) && String(item.organization) === String(filter.organization)) ?? null; },
    async find(filter) { captured.professionalFind = filter; const ids = filter._id?.$in ?? []; return professionalRecords.filter((item) => String(item.organization) === String(filter.organization) && ids.includes(String(item._id))); },
  };
  return { records, captured, service: createCertificateService({ certificateModel, professionalModel, now }) };
}

const createBody = { professionalId: pro, certificateName: " First Aid ", certificateNumber: " fa-2 ", issuingOrganization: "Safety Board", issueDate: "2024-01-01", expiryDate: "2027-01-01" };

test("create derives organization and actor and requires an existing same-organization professional", async () => {
  const h = harness({ initial: [] });
  const result = await h.service.create({ organizationId: org, actorId: actor, body: createBody });
  assert.equal(h.captured.create.organization, org);
  assert.equal(h.captured.create.professional, pro);
  assert.equal(h.captured.create.createdBy, actor);
  assert.equal(result.certificate.certificateNumber, "FA-2");
  assert.deepEqual(h.captured.professionalFindOne, { _id: pro, organization: org });
  const foreign = harness({ initial: [], professionalRecords: [{ _id: pro, organization: other }] });
  await assert.rejects(foreign.service.create({ organizationId: org, actorId: actor, body: createBody }), { status: 404, code: "PROFESSIONAL_NOT_FOUND" });
  const duplicate = harness({ initial: [], modelOverrides: { async create() { throw Object.assign(new Error("duplicate"), { code: 11000, keyPattern: { organization: 1, professional: 1, certificateNumber: 1 } }); } } });
  await assert.rejects(duplicate.service.create({ organizationId: org, actorId: actor, body: createBody }), { status: 409, code: "CERTIFICATE_ALREADY_EXISTS" });
});

test("list applies organization, status, professional, expiry, search, sort and pagination", async () => {
  const h = harness();
  const result = await h.service.list({ organizationId: org, query: { search: "First", professionalId: pro, status: "ACTIVE", expiryState: "DUE_SOON", page: "1", limit: "20", sortBy: "certificateName", sortOrder: "asc" } });
  assert.equal(h.captured.find[0].organization, org);
  assert.equal(h.captured.find[0].status, "ACTIVE");
  assert.equal(h.captured.find[0].professional, pro);
  assert.ok(h.captured.find[0].$or);
  assert.deepEqual(h.captured.find[0].expiryDate, { $gte: new Date("2026-01-01T00:00:00Z"), $lt: new Date("2026-02-01T00:00:00Z") });
  assert.equal(result.pagination.total, 1);
  assert.equal(result.certificates[0].professional.firstName, "Ada");
  assert.equal(result.certificates[0].expiryState, "DUE_SOON");
  assert.equal(h.captured.professionalFind.organization, org);
  const noExpiry = harness({ initial: [record({ expiryDate: null, certificateNumber: null })] });
  assert.equal((await noExpiry.service.list({ organizationId: org, query: { expiryState: "NO_EXPIRY" } })).certificates.length, 1);
});

test("get, update and archive are organization scoped; archive is idempotent and update is read-only after archive", async () => {
  const h = harness();
  const got = await h.service.get({ organizationId: org, certificateId: certId });
  assert.equal(got.certificate.id, certId);
  assert.deepEqual(h.captured.findOne[0], { _id: certId, organization: org });
  const updated = await h.service.update({ organizationId: org, actorId: "user-2", certificateId: certId, body: { certificateName: "Renewed First Aid" } });
  assert.equal(updated.certificate.certificateName, "Renewed First Aid");
  assert.deepEqual(h.captured.updates[0].filter, { _id: certId, organization: org, status: { $ne: "INACTIVE" } });
  assert.equal(h.captured.updates[0].update.$set.updatedBy, "user-2");
  await h.service.archive({ organizationId: org, actorId: actor, certificateId: certId });
  assert.equal((await h.service.archive({ organizationId: org, actorId: actor, certificateId: certId })).certificate.status, "INACTIVE");
  await assert.rejects(h.service.update({ organizationId: org, actorId: actor, certificateId: certId, body: { certificateName: "blocked" } }), { status: 409, code: "CERTIFICATE_INACTIVE" });
  await assert.rejects(h.service.get({ organizationId: other, certificateId: certId }), { status: 404, code: "CERTIFICATE_NOT_FOUND" });
  await assert.rejects(h.service.archive({ organizationId: other, actorId: actor, certificateId: certId }), { status: 404, code: "CERTIFICATE_NOT_FOUND" });
});
