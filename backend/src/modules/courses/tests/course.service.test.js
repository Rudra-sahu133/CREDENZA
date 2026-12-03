import test from "node:test";
import assert from "node:assert/strict";
import { createCourseService } from "../services/course.service.js";

const org = "507f1f77bcf86cd799439011"; const id = "507f1f77bcf86cd799439012"; const actor = "507f1f77bcf86cd799439013";
const row = (changes = {}) => ({ _id: id, organization: org, name: "Ethics", code: "ETH-1", provider: null, description: null, category: "Ethics", creditsAvailable: 3, duration: null, durationUnit: null, status: "ACTIVE", createdBy: actor, updatedBy: actor, createdAt: new Date(), updatedAt: new Date(), ...changes });
function setup({ rows = [row()], override = {} } = {}) {
  const records = rows; const captured = { filters: [], updates: [] };
  const model = { async create(input) { captured.create = input; return row({ ...input }); }, find(filter) { captured.filters.push(filter); const found = records.filter((r) => String(r.organization) === String(filter.organization) && (filter.status === undefined || filter.status === "ALL" || r.status === filter.status) && (!filter.category || r.category === filter.category)); return { sort(v) { captured.sort = v; return this; }, skip(v) { captured.skip = v; return this; }, limit(v) { captured.limit = v; return Promise.resolve(found); } }; }, async countDocuments(filter) { captured.count = filter; return records.length; }, async findOne(filter) { captured.filters.push(filter); return records.find((r) => String(r._id) === String(filter._id) && String(r.organization) === String(filter.organization)) ?? null; }, async findOneAndUpdate(filter, update) { captured.updates.push({ filter, update }); const found = records.find((r) => String(r._id) === String(filter._id) && String(r.organization) === String(filter.organization) && (!filter.status || r.status === filter.status)); if (!found) return null; Object.assign(found, update.$set); return found; }, ...override };
  return { captured, service: createCourseService({ courseModel: model }) };
}
test("course create derives organization and creator; duplicate code maps to conflict", async () => {
  const h = setup(); const result = await h.service.create({ organizationId: org, actorId: actor, body: { name: "Ethics", code: "eth-2" } });
  assert.equal(result.course.code, "ETH-2"); assert.equal(h.captured.create.organization, org); assert.equal(h.captured.create.createdBy, actor);
  const duplicate = setup({ override: { async create() { throw Object.assign(new Error("duplicate"), { code: 11000, keyPattern: { organization: 1, code: 1 } }); } } });
  await assert.rejects(duplicate.service.create({ organizationId: org, actorId: actor, body: { name: "Ethics", code: "ETH-1" } }), { status: 409, code: "COURSE_CODE_TAKEN" });
});
test("course list scopes tenant, supports filters and pagination; get/update/archive are tenant scoped", async () => {
  const h = setup(); const list = await h.service.list({ organizationId: org, query: { category: "Ethics", status: "ACTIVE", page: "1", limit: "20" } });
  assert.equal(list.courses.length, 1); assert.equal(h.captured.filters[0].organization, org); assert.equal(h.captured.sort.name, 1);
  assert.equal((await h.service.get({ organizationId: org, courseId: id })).course.id, id);
  const updated = await h.service.update({ organizationId: org, actorId: "new-actor", courseId: id, body: { name: "Updated" } }); assert.equal(updated.course.name, "Updated");
  assert.deepEqual(h.captured.updates[0].filter, { _id: id, organization: org, status: "ACTIVE" }); assert.equal(h.captured.updates[0].update.$set.updatedBy, "new-actor");
  await h.service.archive({ organizationId: org, actorId: actor, courseId: id });
  assert.equal((await h.service.archive({ organizationId: org, actorId: actor, courseId: id })).course.status, "INACTIVE");
  await assert.rejects(h.service.get({ organizationId: "foreign", courseId: id }), { status: 404, code: "COURSE_NOT_FOUND" });
  await assert.rejects(h.service.update({ organizationId: org, actorId: actor, courseId: id, body: { name: "blocked" } }), { status: 409, code: "COURSE_INACTIVE" });
});
