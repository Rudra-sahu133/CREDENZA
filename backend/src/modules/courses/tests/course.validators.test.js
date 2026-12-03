import test from "node:test";
import assert from "node:assert/strict";
import { validateCourseListQuery, validateCreateCourseBody, validateUpdateCourseBody } from "../validators/course.validators.js";

test("course validators allow normalized fields and reject tenant ownership fields", () => {
  const body = validateCreateCourseBody({ name: "  Ethics ", code: "eth-1", provider: "Board", creditsAvailable: 4, duration: 3, durationUnit: "hours" });
  assert.equal(body.name, "Ethics"); assert.equal(body.code, "ETH-1"); assert.equal(body.durationUnit, "HOURS");
  assert.equal(validateUpdateCourseBody({ description: "Course" }).description, "Course");
  for (const key of ["organization", "createdBy", "updatedBy", "status", "ownerId"]) assert.throws(() => validateCreateCourseBody({ name: "Ethics", [key]: "forged" }), { status: 400 });
  assert.throws(() => validateUpdateCourseBody({}), { status: 400 });
});
test("course validator enforces duration pairs, numeric bounds, query filters and sort allowlist", () => {
  assert.throws(() => validateCreateCourseBody({ name: "Ethics", duration: 2 }), { status: 400, code: "INVALID_DURATION" });
  assert.throws(() => validateCreateCourseBody({ name: "Ethics", creditsAvailable: -1 }), { status: 400 });
  assert.deepEqual(validateCourseListQuery({}), { search: null, category: null, status: "ACTIVE", page: 1, limit: 20, sortBy: "name", sortOrder: "asc" });
  for (const query of [{ status: "BAD" }, { sortBy: "organization" }, { limit: "101" }, { organization: "spoof" }]) assert.throws(() => validateCourseListQuery(query), { status: 400 });
});
