import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { errorHandler } from "../../../middleware/error-handler.js";
import { createLicenseRouter } from "../routes/license.routes.js";

const origin = "http://localhost:3000";
const org = "507f1f77bcf86cd799439011";
const proId = "507f1f77bcf86cd799439012";
const licId = "507f1f77bcf86cd799439013";
const userId = "507f1f77bcf86cd799439014";
const currentLicense = (overrides = {}) => ({ _id: licId, organization: org, professional: proId, licenseType: "CPA", licenseNumber: "CPA-1", issuingAuthority: "Board", jurisdiction: "CA", issueDate: new Date("2020-01-01T00:00:00Z"), expiryDate: new Date("2026-12-31T00:00:00Z"), status: "ACTIVE", renewals: [], createdBy: userId, updatedBy: userId, ...overrides });

async function withServer(app, fn) {
  const server = app.listen(0); await once(server, "listening");
  try { await fn(`http://127.0.0.1:${server.address().port}`); }
  finally { server.closeAllConnections(); await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
}

function appFor({ role = "ORG_ADMIN", session = true, licenseModel = {}, professionalModel = {} } = {}) {
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { req.session = session ? { userId, activeOrganizationId: org, csrfToken: "test-csrf-token", save(callback) { callback(null); } } : {}; next(); });
  const defaultLicenseModel = {
    async create(input) { return { ...currentLicense(), ...input, _id: licId }; },
    find() { return { sort() { return this; }, skip() { return this; }, limit() { return Promise.resolve([]); } }; },
    async countDocuments() { return 0; },
    async findOne(filter) { return String(filter.organization) === org && String(filter._id) === licId ? currentLicense() : null; },
    async findOneAndUpdate(filter, update) { return String(filter.organization) === org && String(filter._id) === licId ? { ...currentLicense(), ...update.$set, renewals: update.$push ? [update.$push.renewals] : [] } : null; },
  };
  app.use("/api/licenses", createLicenseRouter({
    config: { frontendUrl: origin },
    userModel: { async findById(id) { return id === userId ? { _id: userId } : null; } },
    organizationModel: { async findOne(filter) { return String(filter._id) === org && filter.status === "ACTIVE" ? { _id: org, status: "ACTIVE" } : null; } },
    membershipModel: { async findOne(filter) { return String(filter.organization) === org && filter.user === userId && filter.status === "ACTIVE" ? { _id: "m1", role, status: "ACTIVE" } : null; } },
    licenseModel: { ...defaultLicenseModel, ...licenseModel },
    professionalModel: {
      async findOne(filter) { return String(filter._id) === proId && String(filter.organization) === org ? { _id: proId, firstName: "Ada", lastName: "Lovelace", status: "ACTIVE" } : null; },
      async find(filter) { return [{ _id: proId, firstName: "Ada", lastName: "Lovelace" }]; },
      ...professionalModel,
    },
  }));
  app.use(errorHandler);
  return app;
}

const body = { professionalId: proId, licenseType: "CPA", licenseNumber: "CPA-1", issuingAuthority: "Board", jurisdiction: "CA", issueDate: "2020-01-01", expiryDate: "2026-12-31" };

test("license routes reject missing authentication and enforce configured Origin for unsafe methods", async () => {
  await withServer(appFor({ session: false }), async (base) => assert.equal((await fetch(`${base}/api/licenses`)).status, 401));
  let writes = 0;
  await withServer(appFor({ licenseModel: { async create() { writes++; } } }), async (base) => {
    const response = await fetch(`${base}/api/licenses`, { method: "POST", headers: { Origin: "https://attacker.invalid", "Content-Type": "application/json" }, body: JSON.stringify(body) });
    assert.equal(response.status, 403); assert.equal((await response.json()).code, "ORIGIN_NOT_ALLOWED"); assert.equal(writes, 0);
  });
});

test("read routes allow all active roles; create, update, renew, and archive follow role matrix", async () => {
  for (const role of ["ORG_ADMIN", "OPERATIONS", "STAFF"]) {
    await withServer(appFor({ role }), async (base) => {
      assert.equal((await fetch(`${base}/api/licenses`)).status, 200, `${role} list`);
      assert.equal((await fetch(`${base}/api/licenses/${licId}`)).status, 200, `${role} get`);
      const headers = { Origin: origin, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" };
      const create = await fetch(`${base}/api/licenses`, { method: "POST", headers, body: JSON.stringify(body) });
      assert.equal(create.status, role === "STAFF" ? 403 : 201, `${role} create`);
      const update = await fetch(`${base}/api/licenses/${licId}`, { method: "PATCH", headers, body: JSON.stringify({ licenseType: "Updated" }) });
      assert.equal(update.status, role === "STAFF" ? 403 : 200, `${role} update`);
      const renew = await fetch(`${base}/api/licenses/${licId}/renew`, { method: "POST", headers, body: JSON.stringify({ newExpiryDate: "2027-01-01" }) });
      assert.equal(renew.status, role === "STAFF" ? 403 : 200, `${role} renew`);
      const archive = await fetch(`${base}/api/licenses/${licId}`, { method: "DELETE", headers: { Origin: origin, "X-CSRF-Token": "test-csrf-token" } });
      assert.equal(archive.status, role === "ORG_ADMIN" ? 200 : 403, `${role} archive`);
    });
  }
});

test("foreign-organization license IDs are not readable or mutable", async () => {
  const scoped = [];
  const notFoundModel = {
    async findOne(filter) { scoped.push(filter); return null; },
    async findOneAndUpdate(filter) { scoped.push(filter); return null; },
  };
  await withServer(appFor({ licenseModel: notFoundModel }), async (base) => {
    assert.equal((await fetch(`${base}/api/licenses/${licId}`)).status, 404);
    const headers = { Origin: origin, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" };
    assert.equal((await fetch(`${base}/api/licenses/${licId}`, { method: "PATCH", headers, body: JSON.stringify({ licenseType: "Updated" }) })).status, 404);
    assert.equal((await fetch(`${base}/api/licenses/${licId}/renew`, { method: "POST", headers, body: JSON.stringify({ newExpiryDate: "2027-01-01" }) })).status, 404);
    assert.equal((await fetch(`${base}/api/licenses/${licId}`, { method: "DELETE", headers: { Origin: origin, "X-CSRF-Token": "test-csrf-token" } })).status, 404);
  });
  assert.ok(scoped.length >= 4 && scoped.every((filter) => String(filter.organization) === org));
});

test("route rejects malformed license IDs and client-supplied tenant values", async () => {
  await withServer(appFor(), async (base) => {
    assert.equal((await fetch(`${base}/api/licenses/not-an-id`)).status, 400);
    const response = await fetch(`${base}/api/licenses`, { method: "POST", headers: { Origin: origin, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" }, body: JSON.stringify({ ...body, organization: "forged" }) });
    assert.equal(response.status, 400);
  });
});

test("PATCH on an archived license returns 409 LICENSE_INACTIVE", async () => {
  await withServer(appFor({ licenseModel: { async findOne() { return currentLicense({ status: "INACTIVE" }); } } }), async (base) => {
    const response = await fetch(`${base}/api/licenses/${licId}`, {
      method: "PATCH",
      headers: { Origin: origin, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" },
      body: JSON.stringify({ licenseType: "Updated" }),
    });
    assert.equal(response.status, 409);
    assert.equal((await response.json()).code, "LICENSE_INACTIVE");
  });
});
