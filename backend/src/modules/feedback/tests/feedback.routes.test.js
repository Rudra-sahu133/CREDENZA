import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import mongoose from "mongoose";
import express from "express";
import { createApp } from "../../../app.js";

const ORIGIN = "http://localhost:3000";
const USER_ID = "507f1f77bcf86cd799439011";
const ADMIN_ID = "507f1f77bcf86cd799439012";
const ORG_ID = "507f1f77bcf86cd799439013";
const PERSONAL_WS_ID = "507f1f77bcf86cd799439014";

const same = (a, b) => a != null && b != null && String(a) === String(b);

function matches(doc, filter = {}) {
  return Object.entries(filter).every(([key, expected]) => {
    const value = doc[key];
    if (expected && typeof expected === "object" && !(expected instanceof mongoose.Types.ObjectId)) {
      if ("$in" in expected) return expected.$in.some((item) => same(value, item));
      return true;
    }
    return same(value, expected);
  });
}

function makeQueryModel(rows) {
  return {
    rows,
    async create(data) {
      const record = { _id: new mongoose.Types.ObjectId(), ...data, createdAt: new Date() };
      rows.push(record);
      return record;
    },
    find(filter = {}) {
      let matched = rows.filter((row) => matches(row, filter));
      return {
        sort() { return this; },
        skip(n) { matched = matched.slice(n); return this; },
        limit(n) { return Promise.resolve(matched.slice(0, n)); },
        then(resolve, reject) { return Promise.resolve(matched).then(resolve, reject); },
      };
    },
    async findOne(filter = {}) {
      return rows.find((row) => matches(row, filter)) ?? null;
    },
    async findById(id) {
      return rows.find((row) => same(row._id, id)) ?? null;
    },
    async countDocuments(filter = {}) {
      return rows.filter((row) => matches(row, filter)).length;
    },
  };
}

function makeHarness({ initialSession = null } = {}) {
  const users = [
    { _id: USER_ID, name: "Standard User", email: "user@example.com", emailVerified: true },
    { _id: ADMIN_ID, name: "Super Admin", email: "super@example.com", emailVerified: true },
  ];
  const organizations = [{ _id: ORG_ID, name: "Acme Corp", status: "ACTIVE" }];
  const memberships = [{ _id: new mongoose.Types.ObjectId(), user: USER_ID, organization: ORG_ID, role: "STAFF", status: "ACTIVE" }];
  const workspaces = [
    { _id: PERSONAL_WS_ID, type: "PERSONAL", status: "ACTIVE", ownerUserId: USER_ID, organizationId: null },
    { _id: ORG_ID, type: "ORGANIZATION", status: "ACTIVE", ownerUserId: null, organizationId: ORG_ID },
  ];
  const feedbackRows = [];
  const feedbackModel = makeQueryModel(feedbackRows);

  let currentSession = initialSession;
  const wrapper = express();
  wrapper.use((req, _res, next) => {
    if (currentSession) req.session = currentSession;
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
      superAdminEmails: ["super@example.com"],
    },
    userModel: makeQueryModel(users),
    organizationModel: makeQueryModel(organizations),
    membershipModel: makeQueryModel(memberships),
    workspaceModel: makeQueryModel(workspaces),
    feedbackModel,
  }));

  return {
    wrapper,
    feedbackRows,
    setSession(next) { currentSession = next ? { ...next, save(cb) { cb(null); } } : null; },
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

test("POST /api/feedback enforces auth, Origin, CSRF, validation, and server-derived user/workspace", async () => {
  const harness = makeHarness();
  await withServer(harness.wrapper, async (baseUrl) => {
    const unauth = await fetch(`${baseUrl}/api/feedback`, {
      method: "POST",
      headers: { Origin: ORIGIN, "Content-Type": "application/json" },
      body: JSON.stringify({ rating: 5, category: "GENERAL" }),
    });
    assert.equal(unauth.status, 401);

    harness.setSession({
      userId: USER_ID,
      workspaceContextVersion: 1,
      activeWorkspaceId: PERSONAL_WS_ID,
      csrfToken: "tok-1",
    });

    const missingCsrf = await fetch(`${baseUrl}/api/feedback`, {
      method: "POST",
      headers: { Origin: ORIGIN, "Content-Type": "application/json" },
      body: JSON.stringify({ rating: 5, category: "GENERAL" }),
    });
    assert.equal(missingCsrf.status, 403);
    assert.equal((await missingCsrf.json()).code, "CSRF_TOKEN_INVALID");

    const headers = { Origin: ORIGIN, "X-CSRF-Token": "tok-1", "Content-Type": "application/json" };

    // Reject client-supplied ownership fields, invalid ratings, invalid category, >1000 comments
    for (const badBody of [
      { rating: 5, category: "GENERAL", workspaceId: ORG_ID },
      { rating: 5, category: "GENERAL", userId: ADMIN_ID },
      { rating: 6, category: "GENERAL" },
      { rating: 3.5, category: "GENERAL" },
      { rating: 4, category: "OTHER" },
      { rating: 4, category: "BUG", comments: "x".repeat(1001) },
    ]) {
      const bad = await fetch(`${baseUrl}/api/feedback`, { method: "POST", headers, body: JSON.stringify(badBody) });
      assert.equal(bad.status, 400);
    }

    // Valid Personal Workspace feedback
    const personalRes = await fetch(`${baseUrl}/api/feedback`, {
      method: "POST",
      headers,
      body: JSON.stringify({ rating: 5, category: "UI/UX", comments: "  Clean layout  " }),
    });
    assert.equal(personalRes.status, 201);
    const personalBody = await personalRes.json();
    assert.equal(personalBody.feedback.category, "UI_UX");
    assert.equal(personalBody.feedback.comments, "Clean layout");
    assert.equal(personalBody.feedback.workspaceType, "PERSONAL");
    assert.equal(String(harness.feedbackRows[0].user), USER_ID);
    assert.equal(String(harness.feedbackRows[0].workspace), PERSONAL_WS_ID);
    assert.equal(harness.feedbackRows[0].organization, null);

    // Valid Organization Workspace feedback
    harness.setSession({
      userId: USER_ID,
      workspaceContextVersion: 1,
      activeWorkspaceId: ORG_ID,
      activeOrganizationId: ORG_ID,
      csrfToken: "tok-1",
    });
    const orgRes = await fetch(`${baseUrl}/api/feedback`, {
      method: "POST",
      headers,
      body: JSON.stringify({ rating: 4, category: "FEATURE_REQUEST", comments: "" }),
    });
    assert.equal(orgRes.status, 201);
    const orgBody = await orgRes.json();
    assert.equal(orgBody.feedback.workspaceType, "ORGANIZATION");
    assert.equal(orgBody.feedback.comments, null);
    assert.equal(String(harness.feedbackRows[1].workspace), ORG_ID);
    assert.equal(String(harness.feedbackRows[1].organization), ORG_ID);
  });
});

test("GET /api/super-admin/feedback requires SUPER_ADMIN, supports filters, and exposes no user PII", async () => {
  const harness = makeHarness();
  await withServer(harness.wrapper, async (baseUrl) => {
    harness.setSession({
      userId: USER_ID,
      workspaceContextVersion: 1,
      activeWorkspaceId: PERSONAL_WS_ID,
      csrfToken: "tok-1",
    });
    const personalHeaders = { Origin: ORIGIN, "X-CSRF-Token": "tok-1", "Content-Type": "application/json" };
    await fetch(`${baseUrl}/api/feedback`, {
      method: "POST",
      headers: personalHeaders,
      body: JSON.stringify({ rating: 5, category: "GENERAL", comments: "Great" }),
    });
    await fetch(`${baseUrl}/api/feedback`, {
      method: "POST",
      headers: personalHeaders,
      body: JSON.stringify({ rating: 2, category: "BUG", comments: "Minor issue" }),
    });

    // Standard user cannot read super-admin feedback
    const forbidden = await fetch(`${baseUrl}/api/super-admin/feedback`);
    assert.equal(forbidden.status, 403);
    assert.equal((await forbidden.json()).code, "SUPER_ADMIN_REQUIRED");

    // Super Admin can read and filter feedback without PII
    harness.setSession({ userId: ADMIN_ID, role: "SUPER_ADMIN" });
    const allRes = await fetch(`${baseUrl}/api/super-admin/feedback`);
    assert.equal(allRes.status, 200);
    const allBody = await allRes.json();
    assert.equal(allBody.feedback.length, 2);
    assert.equal(allBody.pagination.total, 2);
    assert.equal(JSON.stringify(allBody).includes("user@example.com"), false);
    assert.equal(JSON.stringify(allBody).includes(USER_ID), false);

    const filteredRes = await fetch(`${baseUrl}/api/super-admin/feedback?category=BUG&rating=2`);
    assert.equal(filteredRes.status, 200);
    const filteredBody = await filteredRes.json();
    assert.equal(filteredBody.feedback.length, 1);
    assert.equal(filteredBody.feedback[0].category, "BUG");
    assert.equal(filteredBody.feedback[0].rating, 2);
  });
});
