import test from "node:test";
import assert from "node:assert/strict";
import { validateAssignmentListQuery, validateCreateAssignmentBody, validateUpdateAssignmentBody } from "../validators/course-assignment.validators.js";

const courseId = "507f1f77bcf86cd799439011"; const professionalId = "507f1f77bcf86cd799439012";
test("assignment creation validates date consistency, completion and credits", () => {
  const created = validateCreateAssignmentBody({ courseId, professionalId, assignedAt: "2026-01-01", startDate: "2026-01-02" });
  assert.equal(created.status, "NOT_STARTED"); assert.equal(created.creditsEarned, 0); assert.equal(created.startDate.toISOString(), "2026-01-02T00:00:00.000Z");
  assert.throws(() => validateCreateAssignmentBody({ courseId, professionalId, status: "COMPLETED" }), { status: 400, code: "COMPLETION_DATE_REQUIRED" });
  assert.throws(() => validateCreateAssignmentBody({ courseId, professionalId, status: "COMPLETED", assignedAt: "2026-02-02", completionDate: "2026-02-01" }), { status: 400, code: "INVALID_ASSIGNMENT_DATES" });
  assert.throws(() => validateCreateAssignmentBody({ courseId, professionalId, creditsEarned: -1 }), { status: 400, code: "INVALID_CREDITS" });
  assert.throws(() => validateCreateAssignmentBody({ courseId, professionalId, organization: "forged" }), { status: 400 });
});
test("assignment update enforces legal transitions and completion-date rules", () => {
  const current = { status: "NOT_STARTED", assignedAt: new Date("2026-01-01"), startDate: null, completionDate: null };
  assert.equal(validateUpdateAssignmentBody({ status: "IN_PROGRESS" }, current).status, "IN_PROGRESS");
  assert.throws(() => validateUpdateAssignmentBody({ status: "COMPLETED" }, current), { status: 400, code: "COMPLETION_DATE_REQUIRED" });
  assert.equal(validateUpdateAssignmentBody({ status: "COMPLETED", completionDate: "2026-01-02" }, current).status, "COMPLETED");
  assert.throws(() => validateUpdateAssignmentBody({ status: "NOT_STARTED" }, { ...current, status: "IN_PROGRESS" }), { status: 409, code: "INVALID_STATUS_TRANSITION" });
  assert.throws(() => validateUpdateAssignmentBody({ status: "IN_PROGRESS" }, { ...current, status: "COMPLETED" }), { status: 409, code: "INVALID_STATUS_TRANSITION" });
  assert.throws(() => validateUpdateAssignmentBody({ completionDate: "2026-01-03" }, current), { status: 400, code: "INVALID_COMPLETION_DATE" });
});
test("assignment list validates organization filter IDs, statuses and pagination", () => {
  assert.deepEqual(validateAssignmentListQuery({}), { courseId: null, professionalId: null, status: "OPEN", page: 1, limit: 20, sortBy: "assignedAt", sortOrder: "desc" });
  assert.equal(validateAssignmentListQuery({ status: "all", courseId, professionalId, limit: "100" }).status, "ALL");
  for (const query of [{ status: "ACTIVE" }, { courseId: "bad" }, { sortBy: "organization" }, { limit: "101" }]) assert.throws(() => validateAssignmentListQuery(query), { status: 400 });
});
