import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { errorHandler } from "../../../middleware/error-handler.js";
import { createProfessionalRouter } from "../routes/professional.routes.js";

const FRONTEND_ORIGIN = "http://localhost:3000";
const ORG_ID = "507f1f77bcf86cd799439011";
const PROFESSIONAL_ID = "507f1f77bcf86cd799439099";
const config = { frontendUrl: FRONTEND_ORIGIN };

async function withServer(app, callback) {
  const server = app.listen(0);
  await once(server, "listening");
  try { await callback(`http://127.0.0.1:${server.address().port}`); }
  finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

function createTestApp({ role = "ORG_ADMIN", session = true, membershipStatus = "ACTIVE", professionalModel = {} } = {}) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.session = session ? { userId: "user-1", activeOrganizationId: ORG_ID, csrfToken: "test-csrf-token", save(callback) { callback(null); } } : {};
    next();
  });
  app.use("/api/professionals", createProfessionalRouter({
    config,
    userModel: { async findById(id) { return id === "user-1" ? { _id: id } : null; } },
    organizationModel: { async findOne(query) { return String(query._id) === ORG_ID && query.status === "ACTIVE" ? { _id: ORG_ID, status: "ACTIVE" } : null; } },
    membershipModel: { async findOne(query) {
      return query.user === "user-1" && String(query.organization) === ORG_ID && query.status === "ACTIVE" && membershipStatus === "ACTIVE"
        ? { _id: "membership-1", user: "user-1", organization: ORG_ID, status: membershipStatus, role }
        : null;
    } },
    professionalModel,
  }));
  app.use(errorHandler);
  return app;
}

function listModel() {
  return {
    find() { return { sort() { return this; }, skip() { return this; }, limit() { return Promise.resolve([]); } }; },
    async countDocuments() { return 0; },
  };
}

test("all professional routes require an authenticated user with active organization membership", async () => {
  const app = createTestApp({ session: false });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/professionals`);
    assert.equal(response.status, 401);
  });

  const inactiveMembershipApp = createTestApp({ membershipStatus: "INACTIVE" });
  await withServer(inactiveMembershipApp, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/professionals`);
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, "ORGANIZATION_ACCESS_DENIED");
  });
});

test("unsafe professional routes enforce configured frontend Origin", async () => {
  let creates = 0;
  const app = createTestApp({ professionalModel: { async create(data) { creates += 1; return { _id: PROFESSIONAL_ID, ...data }; } } });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/professionals`, {
      method: "POST",
      headers: { Origin: "https://attacker.example", "Content-Type": "application/json" },
      body: JSON.stringify({ firstName: "Ada", lastName: "Lovelace" }),
    });
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, "ORIGIN_NOT_ALLOWED");
    assert.equal(creates, 0);
  });
});

test("role matrix allows read for all, create/edit for admin and operations, archive for admin only", async () => {
  for (const role of ["ORG_ADMIN", "OPERATIONS", "STAFF"]) {
    const app = createTestApp({ role, professionalModel: listModel() });
    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/professionals`);
      assert.equal(response.status, 200, `${role} should be able to read`);
    });
  }

  for (const role of ["ORG_ADMIN", "OPERATIONS"]) {
    const professionalModel = {
      async create(data) { return { _id: PROFESSIONAL_ID, ...data }; },
      async findOneAndUpdate(filter, update) { return { _id: filter._id, firstName: "Ada", lastName: "Lovelace", status: update.$set.status ?? "ACTIVE", ...update.$set }; },
    };
    const app = createTestApp({ role, professionalModel });
    await withServer(app, async (baseUrl) => {
      const created = await fetch(`${baseUrl}/api/professionals`, { method: "POST", headers: { Origin: FRONTEND_ORIGIN, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" }, body: JSON.stringify({ firstName: "Ada", lastName: "Lovelace" }) });
      assert.equal(created.status, 201, `${role} should create`);
      const edited = await fetch(`${baseUrl}/api/professionals/${PROFESSIONAL_ID}`, { method: "PATCH", headers: { Origin: FRONTEND_ORIGIN, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" }, body: JSON.stringify({ firstName: "Ada Updated" }) });
      assert.equal(edited.status, 200, `${role} should edit`);
      const archived = await fetch(`${baseUrl}/api/professionals/${PROFESSIONAL_ID}`, { method: "DELETE", headers: { Origin: FRONTEND_ORIGIN, "X-CSRF-Token": "test-csrf-token" } });
      assert.equal(archived.status, role === "ORG_ADMIN" ? 200 : 403, `${role} archive permission`);
    });
  }

  const staffApp = createTestApp({ role: "STAFF", professionalModel: { async create() { throw new Error("must not create"); } } });
  await withServer(staffApp, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/professionals`, { method: "POST", headers: { Origin: FRONTEND_ORIGIN, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" }, body: JSON.stringify({ firstName: "Ada", lastName: "Lovelace" }) });
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, "PROFESSIONAL_WRITE_FORBIDDEN");
  });
});

test("restore is ORG_ADMIN only and returns the restored record", async () => {
  for (const role of ["OPERATIONS", "STAFF"]) {
    const app = createTestApp({ role, professionalModel: { async findOneAndUpdate() { throw new Error("must not restore"); } } });
    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/professionals/${PROFESSIONAL_ID}/restore`, { method: "POST", headers: { Origin: FRONTEND_ORIGIN, "X-CSRF-Token": "test-csrf-token" } });
      assert.equal(response.status, 403, `${role} cannot restore`);
      assert.equal((await response.json()).code, "ORG_ADMIN_REQUIRED");
    });
  }

  const app = createTestApp({ professionalModel: {
    async findOneAndUpdate(filter, update) {
      assert.deepEqual(filter, { _id: PROFESSIONAL_ID, organization: ORG_ID, status: "INACTIVE" });
      return { _id: PROFESSIONAL_ID, firstName: "Ada", lastName: "Lovelace", profession: "CPA", status: "ACTIVE", ...update.$set };
    },
  } });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/professionals/${PROFESSIONAL_ID}/restore`, { method: "POST", headers: { Origin: FRONTEND_ORIGIN, "X-CSRF-Token": "test-csrf-token" } });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).professional.status, "ACTIVE");
  });
});

test("API rejects malformed IDs and unsupported query/body fields", async () => {
  const app = createTestApp({ professionalModel: listModel() });
  await withServer(app, async (baseUrl) => {
    const badId = await fetch(`${baseUrl}/api/professionals/not-an-id`);
    assert.equal(badId.status, 400);
    const badQuery = await fetch(`${baseUrl}/api/professionals?sortBy=email`);
    assert.equal(badQuery.status, 400);
    const badBody = await fetch(`${baseUrl}/api/professionals`, { method: "POST", headers: { Origin: FRONTEND_ORIGIN, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" }, body: JSON.stringify({ firstName: "Ada", lastName: "Lovelace", organizationId: "another-org" }) });
    assert.equal(badBody.status, 400);
  });
});

test("duplicate employee ID is returned as HTTP 409", async () => {
  const app = createTestApp({ professionalModel: { async create() { throw Object.assign(new Error("duplicate key"), { code: 11000, keyPattern: { organization: 1, employeeId: 1 } }); } } });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/professionals`, { method: "POST", headers: { Origin: FRONTEND_ORIGIN, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" }, body: JSON.stringify({ firstName: "Ada", lastName: "Lovelace", employeeId: "EMP-1" }) });
    assert.equal(response.status, 409);
    assert.equal((await response.json()).code, "EMPLOYEE_ID_TAKEN");
  });
});

test("cross-organization record IDs return the same not-found response through API", async () => {
  const app = createTestApp({ professionalModel: {
    async findOne(filter) { assert.equal(String(filter.organization), ORG_ID); return null; },
    async findOneAndUpdate(filter) { assert.equal(String(filter.organization), ORG_ID); return null; },
  } });
  await withServer(app, async (baseUrl) => {
    const get = await fetch(`${baseUrl}/api/professionals/${PROFESSIONAL_ID}`);
    assert.equal(get.status, 404);
    assert.equal((await get.json()).code, "PROFESSIONAL_NOT_FOUND");
    const patch = await fetch(`${baseUrl}/api/professionals/${PROFESSIONAL_ID}`, { method: "PATCH", headers: { Origin: FRONTEND_ORIGIN, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" }, body: JSON.stringify({ firstName: "Intruder" }) });
    assert.equal(patch.status, 404);
    const archive = await fetch(`${baseUrl}/api/professionals/${PROFESSIONAL_ID}`, { method: "DELETE", headers: { Origin: FRONTEND_ORIGIN, "X-CSRF-Token": "test-csrf-token" } });
    assert.equal(archive.status, 404);
    const restore = await fetch(`${baseUrl}/api/professionals/${PROFESSIONAL_ID}/restore`, { method: "POST", headers: { Origin: FRONTEND_ORIGIN, "X-CSRF-Token": "test-csrf-token" } });
    assert.equal(restore.status, 404);
  });
});

test("restore duplicate employee ID is returned as HTTP 409", async () => {
  const app = createTestApp({ professionalModel: {
    async findOneAndUpdate() { throw Object.assign(new Error("duplicate key"), { code: 11000, keyPattern: { organization: 1, employeeId: 1 } }); },
  } });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/professionals/${PROFESSIONAL_ID}/restore`, { method: "POST", headers: { Origin: FRONTEND_ORIGIN, "X-CSRF-Token": "test-csrf-token" } });
    assert.equal(response.status, 409);
    assert.equal((await response.json()).code, "EMPLOYEE_ID_TAKEN");
  });
});
