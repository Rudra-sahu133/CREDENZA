import test from "node:test";
import assert from "node:assert/strict";
import Course from "../models/course.model.js";

const org = "507f1f77bcf86cd799439011"; const user = "507f1f77bcf86cd799439012";
const valid = (overrides = {}) => new Course({ organization: org, name: "Ethics", createdBy: user, updatedBy: user, ...overrides });
test("Course requires tenant, name and actors and defaults to active with timestamps", async () => {
  await assert.rejects(new Course({}).validate(), (error) => ["organization", "name", "createdBy", "updatedBy"].every((key) => error.errors[key]));
  const course = valid(); await course.validate(); assert.equal(course.status, "ACTIVE"); assert.equal(course.creditsAvailable, 0); assert.equal(Course.schema.options.timestamps, true);
});
test("Course normalizes fields, validates duration/credits and defines tenant indexes", async () => {
  const course = valid({ name: "  Ethics   101 ", code: " c-1 ", provider: "  Board ", category: "Safety", creditsAvailable: 3, duration: 2, durationUnit: "HOURS" });
  await course.validate(); assert.equal(course.name, "Ethics   101"); assert.equal(course.code, "C-1"); assert.equal(course.provider, "Board");
  await assert.rejects(valid({ duration: 2 }).validate()); await assert.rejects(valid({ creditsAvailable: -1 }).validate());
  assert.equal(Course.schema.path("organization").options.immutable, true); assert.equal(Course.schema.path("createdBy").options.immutable, true);
  const indexes = Course.schema.indexes(); assert.ok(indexes.some(([keys]) => keys.organization === 1 && keys.status === 1 && keys.name === 1));
  const unique = indexes.find(([keys]) => keys.organization === 1 && keys.code === 1); assert.equal(unique[1].unique, true); assert.deepEqual(unique[1].partialFilterExpression, { organization: { $type: "objectId" }, code: { $type: "string" } });
});
