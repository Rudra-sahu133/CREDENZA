import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { errorHandler } from "../../../middleware/error-handler.js";
import { createCourseAssignmentRouter } from "../routes/course-assignment.routes.js";

const origin = "http://localhost:3000"; const org = "507f1f77bcf86cd799439011"; const courseId = "507f1f77bcf86cd799439012"; const proId = "507f1f77bcf86cd799439013"; const assignmentId = "507f1f77bcf86cd799439014"; const user = "507f1f77bcf86cd799439015";
async function serve(app, run) { const server = app.listen(0); await once(server, "listening"); try { await run(`http://127.0.0.1:${server.address().port}`); } finally { server.closeAllConnections(); await new Promise((resolve, reject) => server.close((e) => e ? reject(e) : resolve())); } }
function makeApp({ role = "ORG_ADMIN", session = true, assignmentModel = {} } = {}) {
  const app = express(); app.use(express.json()); app.use((req, _res, next) => { req.session = session ? { userId: user, activeOrganizationId: org, csrfToken: "test-csrf-token", save(cb) { cb(null); } } : {}; next(); });
  const row = { _id: assignmentId, organization: org, course: courseId, professional: proId, status: "NOT_STARTED", assignedAt: new Date("2026-01-01"), creditsEarned: 0, createdBy: user, updatedBy: user, createdAt: new Date(), updatedAt: new Date() };
  app.use("/api/course-assignments", createCourseAssignmentRouter({ config: { frontendUrl: origin }, userModel: { async findById(id) { return id === user ? { _id: user } : null; } }, organizationModel: { async findOne(f) { return String(f._id) === org && f.status === "ACTIVE" ? { _id: org, status: "ACTIVE" } : null; } }, membershipModel: { async findOne(f) { return f.user === user && String(f.organization) === org ? { _id: "m", role, status: "ACTIVE" } : null; } }, assignmentModel: { async create(input) { return { ...row, ...input }; }, find() { return { sort() { return this; }, skip() { return this; }, limit() { return Promise.resolve([row]); } }; }, async countDocuments() { return 1; }, async findOne(f) { return String(f._id) === assignmentId && String(f.organization) === org ? row : null; }, async findOneAndUpdate(f, update) { return String(f._id) === assignmentId && String(f.organization) === org ? { ...row, ...update.$set } : null; }, ...assignmentModel }, courseModel: { async findOne(f) { return String(f._id) === courseId && String(f.organization) === org ? { _id: courseId, name: "Ethics", creditsAvailable: 2, status: "ACTIVE" } : null; }, async find(f) { return [{ _id: courseId, name: "Ethics", creditsAvailable: 2 }]; } }, professionalModel: { async findOne(f) { return String(f._id) === proId && String(f.organization) === org ? { _id: proId, firstName: "Ada", lastName: "Lovelace" } : null; }, async find(f) { return [{ _id: proId, firstName: "Ada", lastName: "Lovelace" }]; } } }));
  app.use(errorHandler); return app;
}
const body = { courseId, professionalId: proId, assignedAt: "2026-01-01" };
test("assignment API requires session and configured Origin for mutations", async () => {
  await serve(makeApp({ session: false }), async (base) => assert.equal((await fetch(`${base}/api/course-assignments`)).status, 401));
  await serve(makeApp(), async (base) => { const response = await fetch(`${base}/api/course-assignments`, { method: "POST", headers: { Origin: "https://evil.invalid", "Content-Type": "application/json" }, body: JSON.stringify(body) }); assert.equal(response.status, 403); assert.equal((await response.json()).code, "ORIGIN_NOT_ALLOWED"); });
});
test("assignment access is read-only for STAFF and writable for ORG_ADMIN/OPERATIONS", async () => {
  for (const role of ["ORG_ADMIN", "OPERATIONS", "STAFF"]) await serve(makeApp({ role }), async (base) => {
    assert.equal((await fetch(`${base}/api/course-assignments`)).status, 200);
    const headers = { Origin: origin, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" };
    assert.equal((await fetch(`${base}/api/course-assignments`, { method: "POST", headers, body: JSON.stringify(body) })).status, role === "STAFF" ? 403 : 201);
    assert.equal((await fetch(`${base}/api/course-assignments/${assignmentId}`, { method: "PATCH", headers, body: JSON.stringify({ status: "IN_PROGRESS" }) })).status, role === "STAFF" ? 403 : 200);
    assert.equal((await fetch(`${base}/api/course-assignments/${assignmentId}`, { method: "DELETE", headers: { Origin: origin, "X-CSRF-Token": "test-csrf-token" } })).status, role === "STAFF" ? 403 : 200);
  });
});
test("assignment ID reads and writes are tenant scoped and malformed IDs rejected", async () => {
  await serve(makeApp({ assignmentModel: { async findOne() { return null; }, async findOneAndUpdate() { return null; } } }), async (base) => {
    assert.equal((await fetch(`${base}/api/course-assignments/${assignmentId}`)).status, 404);
    assert.equal((await fetch(`${base}/api/course-assignments/${assignmentId}`, { method: "PATCH", headers: { Origin: origin, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" }, body: JSON.stringify({ status: "IN_PROGRESS" }) })).status, 404);
    assert.equal((await fetch(`${base}/api/course-assignments/bad`)).status, 400);
  });
});
