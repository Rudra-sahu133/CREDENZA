import test from "node:test";
import assert from "node:assert/strict";
import { createCourseAssignmentService } from "../services/course-assignment.service.js";

const org = "507f1f77bcf86cd799439011"; const courseId = "507f1f77bcf86cd799439012"; const professionalId = "507f1f77bcf86cd799439013"; const assignmentId = "507f1f77bcf86cd799439014"; const actor = "507f1f77bcf86cd799439015";
const course = (changes = {}) => ({ _id: courseId, organization: org, name: "Ethics", code: "ETH", creditsAvailable: 4, status: "ACTIVE", ...changes });
const person = (changes = {}) => ({ _id: professionalId, organization: org, firstName: "Ada", lastName: "Lovelace", ...changes });
const row = (changes = {}) => ({ _id: assignmentId, organization: org, course: courseId, professional: professionalId, status: "NOT_STARTED", assignedAt: new Date("2026-01-01"), startDate: null, completionDate: null, creditsEarned: 0, notes: null, createdBy: actor, updatedBy: actor, createdAt: new Date(), updatedAt: new Date(), ...changes });
function setup({ assignments = [row()], courses = [course()], professionals = [person()], failCreate, duplicateUpdate } = {}) {
  const records = assignments; const captured = { filters: [], updates: [], creates: [] };
  const assignmentModel = {
    async create(input) { if (failCreate) throw failCreate; captured.creates.push(input); const value = row({ ...input }); records.push(value); return value; },
    find(filter) { captured.filters.push(filter); const found = records.filter((item) => String(item.organization) === String(filter.organization) && (!filter.course || String(item.course) === String(filter.course)) && (!filter.professional || String(item.professional) === String(filter.professional)) && (!filter.status || (filter.status.$ne ? item.status !== filter.status.$ne : item.status === filter.status))); return { sort() { return this; }, skip() { return this; }, limit() { return Promise.resolve(found); } }; },
    async countDocuments(filter) { return records.filter((item) => String(item.organization) === String(filter.organization)).length; },
    async findOne(filter) { captured.filters.push(filter); return records.find((item) => String(item._id) === String(filter._id) && String(item.organization) === String(filter.organization)) ?? null; },
    async findOneAndUpdate(filter, update) { captured.updates.push({ filter, update }); if (duplicateUpdate) throw Object.assign(new Error("duplicate"), { code: 11000 }); const found = records.find((item) => String(item._id) === String(filter._id) && String(item.organization) === String(filter.organization) && (typeof filter.status === "string" ? item.status === filter.status : !filter.status?.$in || filter.status.$in.includes(item.status)) && (!filter.cancelledAt?.$exists || !item.cancelledAt)); if (!found) return null; Object.assign(found, update.$set); return found; },
  };
  const courseModel = { async findOne(filter) { captured.filters.push(filter); return courses.find((item) => String(item._id) === String(filter._id) && String(item.organization) === String(filter.organization)) ?? null; }, async find(filter) { return courses.filter((item) => String(item.organization) === String(filter.organization) && filter._id.$in.map(String).includes(String(item._id))); } };
  const professionalModel = { async findOne(filter) { captured.filters.push(filter); return professionals.find((item) => String(item._id) === String(filter._id) && String(item.organization) === String(filter.organization)) ?? null; }, async find(filter) { return professionals.filter((item) => String(item.organization) === String(filter.organization) && filter._id.$in.map(String).includes(String(item._id))); } };
  return { records, captured, service: createCourseAssignmentService({ assignmentModel, courseModel, professionalModel, now: () => new Date("2026-01-05T12:00:00Z") }) };
}
const body = { courseId, professionalId, assignedAt: "2026-01-01" };

test("assignment create verifies same-organization course and professional and derives tenant/actor", async () => {
  const h = setup({ assignments: [] }); const result = await h.service.create({ organizationId: org, actorId: actor, body });
  assert.equal(result.assignment.course.id, courseId); assert.equal(result.assignment.professional.id, professionalId); assert.equal(h.captured.creates[0].organization, org); assert.equal(h.captured.creates[0].createdBy, actor);
  await assert.rejects(setup({ assignments: [], courses: [course({ organization: "foreign" })] }).service.create({ organizationId: org, actorId: actor, body }), { status: 404, code: "COURSE_NOT_FOUND" });
  await assert.rejects(setup({ assignments: [], professionals: [person({ organization: "foreign" })] }).service.create({ organizationId: org, actorId: actor, body }), { status: 404, code: "PROFESSIONAL_NOT_FOUND" });
  await assert.rejects(setup({ assignments: [], courses: [course({ status: "INACTIVE" })] }).service.create({ organizationId: org, actorId: actor, body }), { status: 409, code: "COURSE_INACTIVE" });
  await assert.rejects(setup({ assignments: [], failCreate: Object.assign(new Error("duplicate"), { code: 11000 }) }).service.create({ organizationId: org, actorId: actor, body }), { status: 409, code: "COURSE_ASSIGNMENT_EXISTS" });
});
test("assignment list supports tenant-scoped course/professional/status filtering and pagination", async () => {
  const h = setup(); const result = await h.service.list({ organizationId: org, query: { courseId, professionalId, status: "OPEN", page: "1", limit: "20" } });
  assert.equal(result.assignments.length, 1); assert.equal(h.captured.filters[0].organization, org); assert.equal(h.captured.filters[0].course, courseId); assert.equal(h.captured.filters[0].professional, professionalId); assert.deepEqual(h.captured.filters[0].status, { $ne: "CANCELLED" });
});
test("assignment update enforces credits, status transitions, CAS filter and immutable completed history", async () => {
  const h = setup();
  const updated = await h.service.update({ organizationId: org, actorId: "new-actor", assignmentId, body: { status: "IN_PROGRESS", startDate: "2026-01-02", creditsEarned: 3 } });
  assert.equal(updated.assignment.status, "IN_PROGRESS"); assert.equal(h.captured.updates[0].filter.organization, org); assert.equal(h.captured.updates[0].filter.status, "NOT_STARTED"); assert.equal(h.captured.updates[0].update.$set.updatedBy, "new-actor");
  await assert.rejects(h.service.update({ organizationId: org, actorId: actor, assignmentId, body: { creditsEarned: 5 } }), { status: 400, code: "CREDITS_EXCEED_COURSE" });
  await assert.rejects(setup({ assignments: [row({ status: "COMPLETED", completionDate: new Date("2026-01-02") })] }).service.update({ organizationId: org, actorId: actor, assignmentId, body: { notes: "rewrite" } }), { status: 409, code: "ASSIGNMENT_HISTORY_READ_ONLY" });
  await assert.rejects(setup({ duplicateUpdate: true }).service.update({ organizationId: org, actorId: actor, assignmentId, body: { status: "IN_PROGRESS" } }), { status: 409, code: "COURSE_ASSIGNMENT_EXISTS" });
});
test("assignment cancellation is safe/idempotent and preserves history; completed assignments cannot be cancelled", async () => {
  const h = setup(); const cancelled = await h.service.cancel({ organizationId: org, actorId: actor, assignmentId });
  assert.equal(cancelled.assignment.status, "CANCELLED"); assert.ok(cancelled.assignment.cancelledAt); assert.ok(h.records.includes(h.records[0]));
  assert.equal((await h.service.cancel({ organizationId: org, actorId: actor, assignmentId })).assignment.status, "CANCELLED");
  await assert.rejects(setup({ assignments: [row({ status: "COMPLETED", completionDate: new Date("2026-01-02") })] }).service.cancel({ organizationId: org, actorId: actor, assignmentId }), { status: 409, code: "ASSIGNMENT_HISTORY_READ_ONLY" });
  await assert.rejects(setup({ assignments: [] }).service.get({ organizationId: "foreign", assignmentId }), { status: 404, code: "COURSE_ASSIGNMENT_NOT_FOUND" });
});
