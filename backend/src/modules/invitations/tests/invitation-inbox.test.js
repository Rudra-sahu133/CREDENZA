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
const ORG_1 = "507f1f77bcf86cd799439014";
const ORG_2 = "507f1f77bcf86cd799439015";

const same = (a, b) => a != null && b != null && String(a) === String(b);

function matches(doc, filter = {}) {
  return Object.entries(filter).every(([key, expected]) => {
    const value = doc[key];
    if (expected === null) return value === null || value === undefined;
    if (expected && typeof expected === "object" && !(expected instanceof mongoose.Types.ObjectId) && !(expected instanceof Date)) {
      if ("$ne" in expected) return !same(value, expected.$ne);
      if ("$in" in expected) return expected.$in.some((item) => same(value, item));
      if ("$lte" in expected) return value <= expected.$lte;
      if ("$gt" in expected) return value > expected.$gt;
      return true;
    }
    return same(value, expected);
  });
}

function makeHarness({ userEmailVerified = true, initialMemberships = [], initialInvitations = [] } = {}) {
  const users = [
    { _id: USER_A, email: "alice@example.com", emailVerified: userEmailVerified },
    { _id: USER_B, email: "bob@example.com", emailVerified: true },
  ];
  const organizations = [
    { _id: ORG_1, name: "Org One", slug: "org-one", status: "ACTIVE" },
    { _id: ORG_2, name: "Org Two", slug: "org-two", status: "ACTIVE" },
  ];
  const memberships = [...initialMemberships];
  const invitations = [...initialInvitations];
  const workspaces = [
    { _id: PERSONAL_A, type: "PERSONAL", status: "ACTIVE", ownerUserId: USER_A, organizationId: null },
  ];

  const userModel = {
    async findById(id) { return users.find((u) => same(u._id, id)) ?? null; },
    async findOne(q) { return users.find((u) => (!q._id || same(u._id, q._id)) && (!q.email || u.email === q.email)) ?? null; },
  };
  const organizationModel = {
    async findOne(q) { return organizations.find((o) => (!q._id || same(o._id, q._id)) && (!q.status || o.status === q.status)) ?? null; },
    async find(q) { return organizations.filter((o) => (!q._id?.$in || q._id.$in.some((id) => same(o._id, id))) && (!q.status || o.status === q.status)); },
    async exists(q) { return organizations.some((o) => same(o._id, q._id) && (!q.status || o.status === q.status)); },
    async findOneAndUpdate(filter, update) {
      const org = organizations.find((o) => same(o._id, filter._id));
      if (!org) return null;
      if (update.$set?.membershipMutationLock) org.membershipMutationLock = update.$set.membershipMutationLock;
      return org;
    },
    async updateOne(filter, update) {
      const org = organizations.find((o) => same(o._id, filter._id));
      if (!org) return { matchedCount: 0 };
      if (update.$set) Object.assign(org, update.$set);
      return { matchedCount: 1 };
    },
  };
  const membershipModel = {
    find(q) {
      const matched = memberships.filter((m) => (!q.user || same(m.user, q.user)) && (!q.status || m.status === q.status));
      return {
        async limit(n) { return matched.slice(0, n); },
        then(resolve, reject) { return Promise.resolve(matched).then(resolve, reject); },
      };
    },
    async findOne(q) {
      return memberships.find((m) => (!q.user || same(m.user, q.user)) && (!q.organization || same(m.organization, q.organization)) && (!q.status || m.status === q.status)) ?? null;
    },
    async create(doc) {
      const row = { _id: new mongoose.Types.ObjectId(), ...doc };
      memberships.push(row);
      return row;
    },
    async updateOne(filter, update) {
      const row = memberships.find((m) => matches(m, filter));
      if (!row) return { matchedCount: 0 };
      Object.assign(row, update.$set);
      return { matchedCount: 1 };
    },
    async deleteOne(filter) {
      const idx = memberships.findIndex((m) => matches(m, filter));
      if (idx === -1) return { deletedCount: 0 };
      memberships.splice(idx, 1);
      return { deletedCount: 1 };
    },
  };
  const invitationModel = {
    find(q) {
      const matched = invitations.filter((inv) => matches(inv, q));
      return { async sort() { return matched; } };
    },
    findOne(q) {
      const found = invitations.find((inv) => matches(inv, q)) ?? null;
      return {
        select() { return Promise.resolve(found); },
        then(resolve, reject) { return Promise.resolve(found).then(resolve, reject); },
      };
    },
    async updateMany(filter, update) {
      let modifiedCount = 0;
      for (const inv of invitations) {
        if (matches(inv, filter)) {
          Object.assign(inv, update.$set);
          modifiedCount += 1;
        }
      }
      return { modifiedCount };
    },
    async updateOne(filter, update) {
      const inv = invitations.find((item) => matches(item, filter));
      if (!inv) return { matchedCount: 0 };
      Object.assign(inv, update.$set);
      return { matchedCount: 1 };
    },
  };
  const workspaceModel = {
    async findOne(q) {
      return workspaces.find((w) => (!q._id || same(w._id, q._id)) && (!q.type || w.type === q.type) && (!q.ownerUserId || same(w.ownerUserId, q.ownerUserId)) && (!q.organizationId || same(w.organizationId, q.organizationId))) ?? null;
    },
    async find(q) {
      if (!q?.$or) return workspaces;
      return workspaces.filter((w) => q.$or.some((part) => (part._id?.$in && part._id.$in.some((id) => same(w._id, id))) || (part.organizationId?.$in && part.organizationId.$in.some((id) => same(w.organizationId, id)))));
    },
  };

  let activeSession = {
    userId: USER_A,
    workspaceContextVersion: 1,
    activeWorkspaceId: PERSONAL_A,
    csrfToken: "test-csrf-token",
    save(cb) { cb(null); },
  };

  const wrapper = express();
  wrapper.use((req, _res, next) => {
    req.session = activeSession;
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
    userModel,
    organizationModel,
    membershipModel,
    workspaceModel,
    invitationModel,
  }));

  return {
    wrapper,
    memberships,
    invitations,
    getSession() { return activeSession; },
    setSession(next) { activeSession = { ...next, csrfToken: next.csrfToken ?? "test-csrf-token", save(cb) { cb(null); } }; },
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

test("inbox lists only pending invitations for the authenticated user's verified email without tokenHash", async () => {
  const future = new Date(Date.now() + 86_400_000);
  const past = new Date(Date.now() - 86_400_000);
  const invAlice = new mongoose.Types.ObjectId();
  const invExpired = new mongoose.Types.ObjectId();
  const invBob = new mongoose.Types.ObjectId();
  const harness = makeHarness({
    initialInvitations: [
      { _id: invAlice, organization: ORG_1, email: "alice@example.com", role: "OPERATIONS", tokenHash: "secret-hash-1", status: "PENDING", expiresAt: future, createdAt: new Date() },
      { _id: invExpired, organization: ORG_2, email: "alice@example.com", role: "STAFF", tokenHash: "secret-hash-2", status: "PENDING", expiresAt: past, createdAt: new Date() },
      { _id: invBob, organization: ORG_1, email: "bob@example.com", role: "STAFF", tokenHash: "secret-hash-3", status: "PENDING", expiresAt: future, createdAt: new Date() },
    ],
  });

  await withServer(harness.wrapper, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/invitations/inbox`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.invitations.length, 1);
    assert.equal(body.invitations[0].id, String(invAlice));
    assert.equal(body.invitations[0].organization.name, "Org One");
    assert.equal("tokenHash" in body.invitations[0], false);
    assert.equal(harness.invitations[1].status, "EXPIRED");
  });
});

test("inbox denies unverified email and cross-user email access", async () => {
  const future = new Date(Date.now() + 86_400_000);
  const invBob = new mongoose.Types.ObjectId();
  const unverifiedHarness = makeHarness({ userEmailVerified: false });
  await withServer(unverifiedHarness.wrapper, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/invitations/inbox`);
    assert.equal(res.status, 403);
    assert.equal((await res.json()).code, "VERIFIED_EMAIL_REQUIRED");
  });

  const harness = makeHarness({
    initialInvitations: [
      { _id: invBob, organization: ORG_1, email: "bob@example.com", role: "STAFF", tokenHash: "h", status: "PENDING", expiresAt: future, createdAt: new Date() },
    ],
  });
  await withServer(harness.wrapper, async (baseUrl) => {
    const acceptOther = await fetch(`${baseUrl}/api/invitations/inbox/${invBob}/accept`, {
      method: "POST",
      headers: { Origin: ORIGIN, "X-CSRF-Token": "test-csrf-token" },
    });
    assert.equal(acceptOther.status, 403);
    assert.equal((await acceptOther.json()).code, "INVITATION_EMAIL_MISMATCH");

    const rejectOther = await fetch(`${baseUrl}/api/invitations/inbox/${invBob}/reject`, {
      method: "POST",
      headers: { Origin: ORIGIN, "X-CSRF-Token": "test-csrf-token" },
    });
    assert.equal(rejectOther.status, 403);
    assert.equal((await rejectOther.json()).code, "INVITATION_EMAIL_MISMATCH");
  });
});

test("accepting from inbox creates ACTIVE membership, preserves Personal active Workspace, and makes Org available in workspaces list", async () => {
  const future = new Date(Date.now() + 86_400_000);
  const invAlice = new mongoose.Types.ObjectId();
  const harness = makeHarness({
    initialInvitations: [
      { _id: invAlice, organization: ORG_1, email: "alice@example.com", role: "OPERATIONS", tokenHash: "h1", status: "PENDING", expiresAt: future, createdAt: new Date() },
    ],
  });

  await withServer(harness.wrapper, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/invitations/inbox/${invAlice}/accept`, {
      method: "POST",
      headers: { Origin: ORIGIN, "X-CSRF-Token": "test-csrf-token" },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.membership.role, "OPERATIONS");
    assert.equal(body.membership.status, "ACTIVE");
    assert.equal(harness.getSession().activeWorkspaceId, PERSONAL_A);
    assert.equal(harness.getSession().activeOrganizationId, undefined);

    const list = await fetch(`${baseUrl}/api/workspaces`);
    assert.equal(list.status, 200);
    const workspaces = (await list.json()).workspaces;
    const orgChoice = workspaces.find((item) => item.type === "ORGANIZATION" && item.targetWorkspaceId === ORG_1);
    assert.ok(orgChoice);
    assert.equal(orgChoice.contextRole, "OPERATIONS");
  });
});

test("rejecting from inbox is terminal and inactive membership is never auto-reactivated", async () => {
  const future = new Date(Date.now() + 86_400_000);
  const invReject = new mongoose.Types.ObjectId();
  const invInactive = new mongoose.Types.ObjectId();
  const harness = makeHarness({
    initialMemberships: [
      { _id: new mongoose.Types.ObjectId(), user: USER_A, organization: ORG_2, role: "STAFF", status: "INACTIVE" },
    ],
    initialInvitations: [
      { _id: invReject, organization: ORG_1, email: "alice@example.com", role: "STAFF", tokenHash: "h1", status: "PENDING", expiresAt: future, createdAt: new Date() },
      { _id: invInactive, organization: ORG_2, email: "alice@example.com", role: "ORG_ADMIN", tokenHash: "h2", status: "PENDING", expiresAt: future, createdAt: new Date() },
    ],
  });

  await withServer(harness.wrapper, async (baseUrl) => {
    const rejected = await fetch(`${baseUrl}/api/invitations/inbox/${invReject}/reject`, {
      method: "POST",
      headers: { Origin: ORIGIN, "X-CSRF-Token": "test-csrf-token" },
    });
    assert.equal(rejected.status, 200);
    assert.equal((await rejected.json()).invitation.status, "REJECTED");

    const reAccept = await fetch(`${baseUrl}/api/invitations/inbox/${invReject}/accept`, {
      method: "POST",
      headers: { Origin: ORIGIN, "X-CSRF-Token": "test-csrf-token" },
    });
    assert.equal(reAccept.status, 409);
    assert.equal((await reAccept.json()).code, "INVITATION_NOT_PENDING");

    const inactiveAccept = await fetch(`${baseUrl}/api/invitations/inbox/${invInactive}/accept`, {
      method: "POST",
      headers: { Origin: ORIGIN, "X-CSRF-Token": "test-csrf-token" },
    });
    assert.equal(inactiveAccept.status, 409);
    assert.equal((await inactiveAccept.json()).code, "MEMBERSHIP_INACTIVE");
    assert.equal(harness.memberships[0].status, "INACTIVE");
  });
});
