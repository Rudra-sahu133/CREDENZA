import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { errorHandler } from "../../../middleware/error-handler.js";
import { createCertificateRouter } from "../routes/certificate.routes.js";

const origin = "http://localhost:3000";
const org = "507f1f77bcf86cd799439011";
const proId = "507f1f77bcf86cd799439012";
const certId = "507f1f77bcf86cd799439013";
const userId = "507f1f77bcf86cd799439014";
const row = { _id: certId, organization: org, professional: proId, certificateName: "First Aid", certificateNumber: null, issuingOrganization: "Safety Board", issueDate: new Date("2025-01-01"), expiryDate: null, description: null, status: "ACTIVE", createdBy: userId, updatedBy: userId, createdAt: new Date(), updatedAt: new Date() };

async function withServer(app, run) {
  const server = app.listen(0); await once(server, "listening");
  try { await run(`http://127.0.0.1:${server.address().port}`); }
  finally { server.closeAllConnections(); await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
}

function makeApp({ role = "ORG_ADMIN", session = true, certificateModel = {}, professionalModel = {} } = {}) {
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { req.session = session ? { userId, activeOrganizationId: org, csrfToken: "test-csrf-token", save(callback) { callback(null); } } : {}; next(); });
  const model = {
    async create(input) { return { ...row, ...input }; },
    find() { return { sort() { return this; }, skip() { return this; }, limit() { return Promise.resolve([row]); } }; },
    async countDocuments() { return 1; },
    async findOne(filter) { return String(filter._id) === certId && String(filter.organization) === org ? row : null; },
    async findOneAndUpdate(filter, update) { return String(filter._id) === certId && String(filter.organization) === org ? { ...row, ...update.$set } : null; },
    ...certificateModel,
  };
  app.use("/api/certificates", createCertificateRouter({
    config: { frontendUrl: origin },
    userModel: { async findById(id) { return id === userId ? { _id: userId } : null; } },
    organizationModel: { async findOne(filter) { return String(filter._id) === org && filter.status === "ACTIVE" ? { _id: org, status: "ACTIVE" } : null; } },
    membershipModel: { async findOne(filter) { return String(filter.organization) === org && filter.user === userId && filter.status === "ACTIVE" ? { _id: "m1", role, status: "ACTIVE" } : null; } },
    certificateModel: model,
    professionalModel: { async findOne(filter) { return String(filter._id) === proId && String(filter.organization) === org ? { _id: proId, firstName: "Ada", lastName: "Lovelace" } : null; }, async find() { return [{ _id: proId, firstName: "Ada", lastName: "Lovelace" }]; }, ...professionalModel },
  }));
  app.use(errorHandler); return app;
}

const body = { professionalId: proId, certificateName: "First Aid", issuingOrganization: "Safety Board", issueDate: "2025-01-01" };

test("certificate routes require authentication and configured Origin on writes", async () => {
  await withServer(makeApp({ session: false }), async (base) => assert.equal((await fetch(`${base}/api/certificates`)).status, 401));
  await withServer(makeApp(), async (base) => {
    const response = await fetch(`${base}/api/certificates`, { method: "POST", headers: { Origin: "https://attacker.invalid", "Content-Type": "application/json" }, body: JSON.stringify(body) });
    assert.equal(response.status, 403); assert.equal((await response.json()).code, "ORIGIN_NOT_ALLOWED");
  });
});

test("active roles can read; ORG_ADMIN and OPERATIONS write; only ORG_ADMIN archives", async () => {
  for (const role of ["ORG_ADMIN", "OPERATIONS", "STAFF"]) await withServer(makeApp({ role }), async (base) => {
    assert.equal((await fetch(`${base}/api/certificates`)).status, 200, `${role} list`);
    assert.equal((await fetch(`${base}/api/certificates/${certId}`)).status, 200, `${role} get`);
    const headers = { Origin: origin, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" };
    assert.equal((await fetch(`${base}/api/certificates`, { method: "POST", headers, body: JSON.stringify(body) })).status, role === "STAFF" ? 403 : 201, `${role} create`);
    assert.equal((await fetch(`${base}/api/certificates/${certId}`, { method: "PATCH", headers, body: JSON.stringify({ certificateName: "Updated" }) })).status, role === "STAFF" ? 403 : 200, `${role} update`);
    assert.equal((await fetch(`${base}/api/certificates/${certId}`, { method: "DELETE", headers: { Origin: origin, "X-CSRF-Token": "test-csrf-token" } })).status, role === "ORG_ADMIN" ? 200 : 403, `${role} archive`);
  });
});

test("certificate IDs remain tenant scoped and malformed IDs/client tenant values are rejected", async () => {
  const filters = [];
  await withServer(makeApp({ certificateModel: { async findOne(filter) { filters.push(filter); return null; }, async findOneAndUpdate(filter) { filters.push(filter); return null; } } }), async (base) => {
    assert.equal((await fetch(`${base}/api/certificates/${certId}`)).status, 404);
    assert.equal((await fetch(`${base}/api/certificates/${certId}`, { method: "DELETE", headers: { Origin: origin, "X-CSRF-Token": "test-csrf-token" } })).status, 404);
    assert.equal((await fetch(`${base}/api/certificates/not-an-id`)).status, 400);
    const response = await fetch(`${base}/api/certificates`, { method: "POST", headers: { Origin: origin, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" }, body: JSON.stringify({ ...body, organization: "forged" }) });
    assert.equal(response.status, 400);
  });
  assert.ok(filters.length >= 2 && filters.every((filter) => String(filter.organization) === org));
});
