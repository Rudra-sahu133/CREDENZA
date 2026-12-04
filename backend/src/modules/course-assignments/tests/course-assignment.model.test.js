import test from "node:test";
import assert from "node:assert/strict";
import Assignment from "../models/course-assignment.model.js";

const org = "507f1f77bcf86cd799439011"; const course = "507f1f77bcf86cd799439012"; const professional = "507f1f77bcf86cd799439013"; const user = "507f1f77bcf86cd799439014";
const valid = (overrides = {}) => new Assignment({ organization: org, course, professional, assignedAt: "2026-01-02", createdBy: user, updatedBy: user, ...overrides });
test("Course assignment requires tenant relationships, actors and date; defaults status and credits", async () => {
  await assert.rejects(new Assignment({}).validate(), (error) => ["organization", "course", "professional", "assignedAt", "createdBy", "updatedBy"].every((key) => error.errors[key]));
  const record = valid(); await record.validate(); assert.equal(record.status, "NOT_STARTED"); assert.equal(record.creditsEarned, 0); assert.equal(Assignment.schema.options.timestamps, true);
  assert.equal(record.assignedAt.toISOString(), "2026-01-02T00:00:00.000Z");
});
test("Course assignment defines organization relationship indexes and terminal states release open-assignment uniqueness", () => {
  for (const [field, ref] of [["organization", "Organization"], ["course", "Course"], ["professional", "Professional"], ["createdBy", "User"], ["updatedBy", "User"]]) assert.equal(Assignment.schema.path(field).options.ref, ref);
  const indexes = Assignment.schema.indexes();
  assert.ok(indexes.some(([keys]) => keys.organization === 1 && keys.professional === 1 && keys.status === 1));
  const unique = indexes.find(([keys]) => keys.organization === 1 && keys.course === 1 && keys.professional === 1);
  assert.equal(unique[1].unique, true); assert.deepEqual(unique[1].partialFilterExpression, { organization: { $type: "objectId" }, isOpen: true });
});
