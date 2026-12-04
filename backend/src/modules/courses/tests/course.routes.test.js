import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { errorHandler } from "../../../middleware/error-handler.js";
import { createCourseRouter } from "../routes/course.routes.js";

const origin = "http://localhost:3000"; const org = "507f1f77bcf86cd799439011"; const courseId = "507f1f77bcf86cd799439012"; const user = "507f1f77bcf86cd799439013";
async function serve(app, run) { const server = app.listen(0); await once(server, "listening"); try { await run(`http://127.0.0.1:${server.address().port}`); } finally { server.closeAllConnections(); await new Promise((resolve, reject) => server.close((e) => e ? reject(e) : resolve())); } }
function makeApp({ role = "ORG_ADMIN", session = true, courseModel = {} } = {}) {
  const app = express(); app.use(express.json()); app.use((req, _res, next) => { req.session = session ? { userId: user, activeOrganizationId: org, csrfToken: "test-csrf-token", save(cb) { cb(null); } } : {}; next(); });
  const record = { _id: courseId, organization: org, name: "Ethics", code: "ETH", creditsAvailable: 0, status: "ACTIVE", createdBy: user, updatedBy: user, createdAt: new Date(), updatedAt: new Date() };
  app.use("/api/courses", createCourseRouter({ config: { frontendUrl: origin }, userModel: { async findById(id) { return id === user ? { _id: user } : null; } }, organizationModel: { async findOne(f) { return String(f._id) === org && f.status === "ACTIVE" ? { _id: org, status: "ACTIVE" } : null; } }, membershipModel: { async findOne(f) { return f.user === user && String(f.organization) === org ? { _id: "m", role, status: "ACTIVE" } : null; } }, courseModel: { async create(input) { return { ...record, ...input }; }, find() { return { sort() { return this; }, skip() { return this; }, limit() { return Promise.resolve([record]); } }; }, async countDocuments() { return 1; }, async findOne(f) { return String(f._id) === courseId && String(f.organization) === org ? record : null; }, async findOneAndUpdate(f, update) { return String(f._id) === courseId && String(f.organization) === org ? { ...record, ...update.$set } : null; }, ...courseModel } }));
  app.use(errorHandler); return app;
}
test("course API requires a session and exact configured Origin for mutations", async () => {
  await serve(makeApp({ session: false }), async (base) => assert.equal((await fetch(`${base}/api/courses`)).status, 401));
  await serve(makeApp(), async (base) => { const response = await fetch(`${base}/api/courses`, { method: "POST", headers: { Origin: "https://evil.invalid", "Content-Type": "application/json" }, body: JSON.stringify({ name: "Ethics" }) }); assert.equal(response.status, 403); assert.equal((await response.json()).code, "ORIGIN_NOT_ALLOWED"); });
});
test("courses allow all roles to read, OPERATIONS and ORG_ADMIN to write, and ORG_ADMIN only to archive", async () => {
  for (const role of ["ORG_ADMIN", "OPERATIONS", "STAFF"]) await serve(makeApp({ role }), async (base) => {
    assert.equal((await fetch(`${base}/api/courses`)).status, 200);
    const headers = { Origin: origin, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" };
    assert.equal((await fetch(`${base}/api/courses`, { method: "POST", headers, body: JSON.stringify({ name: "Ethics" }) })).status, role === "STAFF" ? 403 : 201);
    assert.equal((await fetch(`${base}/api/courses/${courseId}`, { method: "PATCH", headers, body: JSON.stringify({ name: "Updated" }) })).status, role === "STAFF" ? 403 : 200);
    assert.equal((await fetch(`${base}/api/courses/${courseId}`, { method: "DELETE", headers: { Origin: origin, "X-CSRF-Token": "test-csrf-token" } })).status, role === "ORG_ADMIN" ? 200 : 403);
  });
});
test("courses reject foreign tenant records and client-supplied tenant fields", async () => {
  await serve(makeApp({ courseModel: { async findOne() { return null; }, async findOneAndUpdate() { return null; } } }), async (base) => {
    assert.equal((await fetch(`${base}/api/courses/${courseId}`)).status, 404);
    assert.equal((await fetch(`${base}/api/courses/not-an-id`)).status, 400);
    const response = await fetch(`${base}/api/courses`, { method: "POST", headers: { Origin: origin, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" }, body: JSON.stringify({ name: "Ethics", organization: "forged" }) }); assert.equal(response.status, 400);
  });
});
