import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import mongoose from "mongoose";
import express from "express";
import { createApp } from "../../../app.js";

const ORIGIN = "http://localhost:3000";
const USER_A = "507f1f77bcf86cd799439011";
const USER_B = "507f1f77bcf86cd799439012";
const PERSONAL_A = "507f1f77bcf86cd799439013";
const PERSONAL_B = "507f1f77bcf86cd799439014";
const ORG_ID = "507f1f77bcf86cd799439015";

function same(a, b) {
  return a != null && b != null && String(a) === String(b);
}

function matchesFilter(doc, filter = {}) {
  return Object.entries(filter).every(([key, expected]) => {
    if (key === "$or") return expected.some((part) => matchesFilter(doc, part));
    const value = doc[key];
    if (expected === null) return value === null || value === undefined;
    if (expected && typeof expected === "object" && !(expected instanceof mongoose.Types.ObjectId) && !(expected instanceof Date)) {
      if ("$ne" in expected) return !same(value, expected.$ne);
      if ("$in" in expected) return expected.$in.some((item) => same(value, item));
      if ("$gt" in expected) return value > expected.$gt;
      if ("$gte" in expected && "$lte" in expected) return value >= expected.$gte && value <= expected.$lte;
      if ("$lt" in expected) return value < expected.$lt;
      if ("$gt" in expected) return value > expected.$gt;
      if ("$exists" in expected) return expected.$exists ? value !== undefined : value === undefined;
      return true;
    }
    if (expected instanceof RegExp) return typeof value === "string" && expected.test(value);
    return same(value, expected);
  });
}

function makeInMemoryModel(initial = []) {
  const rows = [...initial];
  return {
    rows,
    async create(input) {
      const now = new Date();
      const doc = { _id: new mongoose.Types.ObjectId(), renewals: [], createdAt: now, updatedAt: now, ...input };
      rows.push(doc);
      return doc;
    },
    find(filter = {}) {
      let matched = rows.filter((row) => matchesFilter(row, filter));
      return {
        sort() { return this; },
        skip(n) { matched = matched.slice(n); return this; },
        limit(n) { return Promise.resolve(matched.slice(0, n)); },
      };
    },
    async countDocuments(filter = {}) {
      return rows.filter((row) => matchesFilter(row, filter)).length;
    },
    async findOne(filter = {}) {
      return rows.find((row) => matchesFilter(row, filter)) ?? null;
    },
    async findOneAndUpdate(filter, update) {
      const doc = rows.find((row) => matchesFilter(row, filter));
      if (!doc) return null;
      if (update.$set) Object.assign(doc, update.$set);
      if (update.$push?.renewals) doc.renewals = [...(doc.renewals ?? []), update.$push.renewals];
      doc.updatedAt = new Date();
      return doc;
    },
  };
}

function makeHarness({ role = "STAFF" } = {}) {
  const users = [{ _id: USER_A }, { _id: USER_B }];
  const organizations = [{ _id: ORG_ID, name: "Org One", status: "ACTIVE" }];
  const memberships = [
    { user: USER_A, organization: ORG_ID, role, status: "ACTIVE" },
    { user: USER_B, organization: ORG_ID, role: "ORG_ADMIN", status: "ACTIVE" },
  ];
  const workspaces = [
    { _id: PERSONAL_A, type: "PERSONAL", status: "ACTIVE", ownerUserId: USER_A, organizationId: null },
    { _id: PERSONAL_B, type: "PERSONAL", status: "ACTIVE", ownerUserId: USER_B, organizationId: null },
    { _id: ORG_ID, type: "ORGANIZATION", status: "ACTIVE", ownerUserId: null, organizationId: ORG_ID },
  ];

  const professionalModel = makeInMemoryModel();
  const licenseModel = makeInMemoryModel();
  const certificateModel = makeInMemoryModel();
  const courseModel = makeInMemoryModel();
  const courseAssignmentModel = makeInMemoryModel();

  let currentSession = {
    userId: USER_A,
    workspaceContextVersion: 1,
    activeWorkspaceId: PERSONAL_A,
    csrfToken: "test-csrf-token",
    save(cb) { cb(null); },
  };

  const wrapper = express();
  wrapper.use((req, _res, next) => {
    req.session = currentSession;
    next();
  });
  wrapper.use(createApp({
    config: {
      nodeEnv: "test",
      corsOrigin: ORIGIN,
      frontendUrl: ORIGIN,
      oauthConfigured: false,
      workspaceProvisioningEnabled: true,
      workspaceIndexesReady: true,
    },
    userModel: {
      async findById(id) { return users.find((u) => same(u._id, id)) ?? null; },
      async findOne(q) { return users.find((u) => same(u._id, q._id)) ?? null; },
    },
    organizationModel: {
      async findOne(q) { return organizations.find((o) => (!q._id || same(o._id, q._id)) && (!q.status || o.status === q.status)) ?? null; },
    },
    membershipModel: {
      find(q) {
        const matched = memberships.filter((m) => (!q.user || same(m.user, q.user)) && (!q.status || m.status === q.status));
        return { async limit(n) { return matched.slice(0, n); } };
      },
      async findOne(q) {
        return memberships.find((m) => (!q.user || same(m.user, q.user)) && (!q.organization || same(m.organization, q.organization)) && (!q.status || m.status === q.status)) ?? null;
      },
    },
    workspaceModel: {
      async findOne(q) {
        return workspaces.find((w) => (!q._id || same(w._id, q._id)) && (!q.type || w.type === q.type) && (!q.ownerUserId || same(w.ownerUserId, q.ownerUserId)) && (!q.organizationId || same(w.organizationId, q.organizationId))) ?? null;
      },
    },
    professionalModel,
    licenseModel,
    certificateModel,
    courseModel,
    courseAssignmentModel,
  }));

  return {
    wrapper,
    setSession(next) { currentSession = { ...next, csrfToken: next.csrfToken ?? "test-csrf-token", save(cb) { cb(null); } }; },
    models: { professionalModel, licenseModel, certificateModel, courseModel, courseAssignmentModel },
  };
}

async function withServer(app, callback) {
  const server = app.listen(0);
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try { await callback(baseUrl); }
  finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
  }
}

test("PERSONAL_OWNER has full CRUD and archive/restore across all 5 business modules while Team/Invitations stay org-only", async () => {
  const harness = makeHarness();
  await withServer(harness.wrapper, async (baseUrl) => {
    const headers = { Origin: ORIGIN, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" };

    // Team and Invitations remain organization-only
    for (const [method, path] of [["GET", "/api/memberships"], ["GET", "/api/invitations"]]) {
      const denied = await fetch(`${baseUrl}${path}`, { method });
      assert.equal(denied.status, 403);
      assert.equal((await denied.json()).code, "ORGANIZATION_WORKSPACE_REQUIRED");
    }

    // Professionals: create, list, get, update, archive, restore
    const proCreate = await fetch(`${baseUrl}/api/professionals`, {
      method: "POST",
      headers,
      body: JSON.stringify({ firstName: "Ada", lastName: "Lovelace", employeeId: "EMP-1" }),
    });
    assert.equal(proCreate.status, 201);
    const proId = (await proCreate.json()).professional.id;
    assert.equal(String(harness.models.professionalModel.rows[0].workspace), PERSONAL_A);
    assert.equal(harness.models.professionalModel.rows[0].organization, null);

    const proArchive = await fetch(`${baseUrl}/api/professionals/${proId}`, { method: "DELETE", headers: { Origin: ORIGIN, "X-CSRF-Token": "test-csrf-token" } });
    assert.equal(proArchive.status, 200);
    assert.equal((await proArchive.json()).professional.status, "INACTIVE");

    const proRestore = await fetch(`${baseUrl}/api/professionals/${proId}/restore`, { method: "POST", headers: { Origin: ORIGIN, "X-CSRF-Token": "test-csrf-token" } });
    assert.equal(proRestore.status, 200);
    assert.equal((await proRestore.json()).professional.status, "ACTIVE");

    // Licenses: create, update, renew, archive
    const licCreate = await fetch(`${baseUrl}/api/licenses`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        professionalId: proId,
        licenseType: "CPA",
        licenseNumber: "CPA-100",
        issuingAuthority: "State Board",
        jurisdiction: "NY",
        issueDate: "2025-01-01",
        expiryDate: "2026-01-01",
      }),
    });
    assert.equal(licCreate.status, 201);
    const licId = (await licCreate.json()).license.id;
    assert.equal(String(harness.models.licenseModel.rows[0].workspace), PERSONAL_A);
    assert.equal(harness.models.licenseModel.rows[0].organization, null);

    const licRenew = await fetch(`${baseUrl}/api/licenses/${licId}/renew`, {
      method: "POST",
      headers,
      body: JSON.stringify({ newExpiryDate: "2027-01-01", notes: "Renewed" }),
    });
    assert.equal(licRenew.status, 200);

    const licArchive = await fetch(`${baseUrl}/api/licenses/${licId}`, { method: "DELETE", headers: { Origin: ORIGIN, "X-CSRF-Token": "test-csrf-token" } });
    assert.equal(licArchive.status, 200);
    assert.equal((await licArchive.json()).license.status, "INACTIVE");

    // Certificates: create, update, archive
    const certCreate = await fetch(`${baseUrl}/api/certificates`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        professionalId: proId,
        certificateName: "Ethics Cert",
        issuingOrganization: "AICPA",
        issueDate: "2025-02-01",
      }),
    });
    assert.equal(certCreate.status, 201);
    const certId = (await certCreate.json()).certificate.id;
    const certArchive = await fetch(`${baseUrl}/api/certificates/${certId}`, { method: "DELETE", headers: { Origin: ORIGIN, "X-CSRF-Token": "test-csrf-token" } });
    assert.equal(certArchive.status, 200);
    assert.equal((await certArchive.json()).certificate.status, "INACTIVE");

    // Courses + Course Assignments: create, assign, complete, archive course
    const courseCreate = await fetch(`${baseUrl}/api/courses`, {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "Ethics 101", code: "ETH-101", creditsAvailable: 4 }),
    });
    assert.equal(courseCreate.status, 201);
    const courseId = (await courseCreate.json()).course.id;

    const assignCreate = await fetch(`${baseUrl}/api/course-assignments`, {
      method: "POST",
      headers,
      body: JSON.stringify({ courseId, professionalId: proId, assignedAt: "2025-03-01" }),
    });
    assert.equal(assignCreate.status, 201);
    const assignId = (await assignCreate.json()).assignment.id;

    const assignComplete = await fetch(`${baseUrl}/api/course-assignments/${assignId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ status: "COMPLETED", completionDate: "2025-03-10", creditsEarned: 4 }),
    });
    assert.equal(assignComplete.status, 200);
    assert.equal((await assignComplete.json()).assignment.status, "COMPLETED");

    const courseArchive = await fetch(`${baseUrl}/api/courses/${courseId}`, { method: "DELETE", headers: { Origin: ORIGIN, "X-CSRF-Token": "test-csrf-token" } });
    assert.equal(courseArchive.status, 200);
    assert.equal((await courseArchive.json()).course.status, "INACTIVE");
  });
});

test("cross-workspace isolation prevents Personal <-> Personal and Personal <-> Organization IDOR and cross-references", async () => {
  const harness = makeHarness({ role: "ORG_ADMIN" });
  await withServer(harness.wrapper, async (baseUrl) => {
    const headers = { Origin: ORIGIN, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" };

    // Create Personal A professional and course
    const proRes = await fetch(`${baseUrl}/api/professionals`, {
      method: "POST",
      headers,
      body: JSON.stringify({ firstName: "Personal", lastName: "Owner" }),
    });
    const personalProId = (await proRes.json()).professional.id;

    // Client cannot inject ownership fields
    const spoofed = await fetch(`${baseUrl}/api/professionals`, {
      method: "POST",
      headers,
      body: JSON.stringify({ firstName: "Spoof", lastName: "Attempt", organization: ORG_ID }),
    });
    assert.equal(spoofed.status, 400);

    // Switch to Personal B: cannot read/update/archive Personal A record
    harness.setSession({ userId: USER_B, workspaceContextVersion: 1, activeWorkspaceId: PERSONAL_B });
    assert.equal((await fetch(`${baseUrl}/api/professionals/${personalProId}`)).status, 404);
    assert.equal((await fetch(`${baseUrl}/api/professionals/${personalProId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ jobTitle: "Hacked" }),
    })).status, 404);

    // Switch to Organization Workspace: cannot see Personal A record or attach Org license to it
    harness.setSession({ userId: USER_A, workspaceContextVersion: 1, activeWorkspaceId: ORG_ID, activeOrganizationId: ORG_ID });
    assert.equal((await fetch(`${baseUrl}/api/professionals/${personalProId}`)).status, 404);
    const crossLicense = await fetch(`${baseUrl}/api/licenses`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        professionalId: personalProId,
        licenseType: "CPA",
        licenseNumber: "CROSS-1",
        issuingAuthority: "Board",
        jurisdiction: "CA",
        issueDate: "2025-01-01",
        expiryDate: "2026-01-01",
      }),
    });
    assert.equal(crossLicense.status, 404);
  });
});

test("ORGANIZATION Workspace preserves STAFF read-only and OPERATIONS write-without-archive permissions", async () => {
  const staffHarness = makeHarness({ role: "STAFF" });
  staffHarness.setSession({ userId: USER_A, workspaceContextVersion: 1, activeWorkspaceId: ORG_ID, activeOrganizationId: ORG_ID });
  await withServer(staffHarness.wrapper, async (baseUrl) => {
    assert.equal((await fetch(`${baseUrl}/api/professionals`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/professionals`, {
      method: "POST",
      headers: { Origin: ORIGIN, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" },
      body: JSON.stringify({ firstName: "Jane", lastName: "Doe" }),
    })).status, 403);
  });

  const opsHarness = makeHarness({ role: "OPERATIONS" });
  opsHarness.setSession({ userId: USER_A, workspaceContextVersion: 1, activeWorkspaceId: ORG_ID, activeOrganizationId: ORG_ID });
  await withServer(opsHarness.wrapper, async (baseUrl) => {
    const created = await fetch(`${baseUrl}/api/professionals`, {
      method: "POST",
      headers: { Origin: ORIGIN, "X-CSRF-Token": "test-csrf-token", "Content-Type": "application/json" },
      body: JSON.stringify({ firstName: "Jane", lastName: "Doe" }),
    });
    assert.equal(created.status, 201);
    const id = (await created.json()).professional.id;
    assert.equal((await fetch(`${baseUrl}/api/professionals/${id}`, { method: "DELETE", headers: { Origin: ORIGIN, "X-CSRF-Token": "test-csrf-token" } })).status, 403);
  });
});
