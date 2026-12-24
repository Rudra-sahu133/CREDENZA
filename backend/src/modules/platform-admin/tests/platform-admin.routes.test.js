import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import mongoose from "mongoose";
import express from "express";
import { createApp } from "../../../app.js";
import { createPlatformAdminService } from "../services/platform-admin.service.js";

const ORIGIN = "http://localhost:3000";
const USER_ADMIN = "507f1f77bcf86cd799439011";
const USER_MULTI_ORG = "507f1f77bcf86cd799439012";
const USER_UNVERIFIED = "507f1f77bcf86cd799439013";
const ORG_1 = "507f1f77bcf86cd799439014";
const ORG_2 = "507f1f77bcf86cd799439015";
const WS_PERSONAL_1 = "507f1f77bcf86cd799439016";

const same = (a, b) => a != null && b != null && String(a) === String(b);

function matches(doc, filter = {}) {
  return Object.entries(filter).every(([key, expected]) => {
    if (key === "$or") return expected.some((part) => matches(doc, part));
    const value = doc[key];
    if (expected instanceof RegExp) return typeof value === "string" && expected.test(value);
    if (expected && typeof expected === "object" && !(expected instanceof mongoose.Types.ObjectId) && !(expected instanceof Date)) {
      if ("$in" in expected && !expected.$in.some((item) => same(value, item))) return false;
      if ("$ne" in expected && same(value, expected.$ne)) return false;
      if ("$gt" in expected && !(value != null && value > expected.$gt)) return false;
      if ("$gte" in expected && !(value != null && value >= expected.$gte)) return false;
      if ("$lt" in expected && !(value != null && value < expected.$lt)) return false;
      if ("$lte" in expected && !(value != null && value <= expected.$lte)) return false;
      return true;
    }
    return same(value, expected);
  });
}

function makeQueryModel(rows) {
  return {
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

function makeHarness({ sessionUserId = USER_ADMIN, superAdminEmails = ["super@example.com"] } = {}) {
  const now = new Date();
  const future = new Date(Date.now() + 86_400_000);
  const users = [
    { _id: USER_ADMIN, googleId: "g-1", name: "Super User", email: "super@example.com", emailVerified: true, createdAt: now },
    { _id: USER_MULTI_ORG, googleId: "g-2", name: "Multi Org User", email: "member@example.com", emailVerified: true, createdAt: now },
    { _id: USER_UNVERIFIED, googleId: "g-3", name: "Unverified Admin", email: "unverified-super@example.com", emailVerified: false, createdAt: now },
  ];
  const organizations = [
    { _id: ORG_1, name: "Alpha Health", slug: "alpha-health", industry: "Healthcare", status: "ACTIVE", createdBy: USER_ADMIN, createdAt: now },
    { _id: ORG_2, name: "Beta Legal", slug: "beta-legal", industry: "Legal", status: "ACTIVE", createdBy: USER_MULTI_ORG, createdAt: now },
  ];
  const memberships = [
    { _id: new mongoose.Types.ObjectId(), user: USER_ADMIN, organization: ORG_1, role: "ORG_ADMIN", status: "ACTIVE", joinedAt: now },
    { _id: new mongoose.Types.ObjectId(), user: USER_MULTI_ORG, organization: ORG_1, role: "OPERATIONS", status: "ACTIVE", joinedAt: now },
    { _id: new mongoose.Types.ObjectId(), user: USER_MULTI_ORG, organization: ORG_2, role: "STAFF", status: "ACTIVE", joinedAt: now },
  ];
  const workspaces = [
    { _id: WS_PERSONAL_1, type: "PERSONAL", status: "ACTIVE", ownerUserId: USER_ADMIN, organizationId: null, createdAt: now },
    { _id: ORG_1, type: "ORGANIZATION", status: "ACTIVE", ownerUserId: null, organizationId: ORG_1, createdAt: now },
  ];
  const invitations = [
    { _id: new mongoose.Types.ObjectId(), organization: ORG_1, email: "pending@example.com", role: "STAFF", status: "PENDING", expiresAt: future, createdAt: now },
    { _id: new mongoose.Types.ObjectId(), organization: ORG_2, email: "rejected@example.com", role: "OPERATIONS", status: "REJECTED", expiresAt: future, createdAt: now, rejectedAt: now },
  ];
  const professionals = [
    { _id: new mongoose.Types.ObjectId(), organization: ORG_1 },
    { _id: new mongoose.Types.ObjectId(), organization: ORG_2 },
  ];
  const licenses = [{ _id: new mongoose.Types.ObjectId(), organization: ORG_1 }];
  const certificates = [{ _id: new mongoose.Types.ObjectId(), organization: ORG_1, certificateName: "Private Cert", certificateNumber: "SECRET-99" }];

  let currentSession = sessionUserId
    ? { userId: sessionUserId, role: "SUPER_ADMIN", save(cb) { cb(null); } }
    : null;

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
      superAdminEmails,
    },
    userModel: makeQueryModel(users),
    organizationModel: makeQueryModel(organizations),
    membershipModel: makeQueryModel(memberships),
    workspaceModel: makeQueryModel(workspaces),
    invitationModel: makeQueryModel(invitations),
    professionalModel: makeQueryModel(professionals),
    licenseModel: makeQueryModel(licenses),
    certificateModel: makeQueryModel(certificates),
  }));

  return {
    wrapper,
    setUser(userId) { currentSession = userId ? { userId, role: "SUPER_ADMIN", save(cb) { cb(null); } } : null; },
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

test("super-admin endpoints deny unauthenticated, non-allowlisted, and unverified-email callers", async () => {
  const unauth = makeHarness({ sessionUserId: null });
  await withServer(unauth.wrapper, async (baseUrl) => {
    assert.equal((await fetch(`${baseUrl}/api/super-admin/overview`)).status, 401);
  });

  const nonAdmin = makeHarness({ sessionUserId: USER_MULTI_ORG });
  await withServer(nonAdmin.wrapper, async (baseUrl) => {
    for (const path of ["/overview", "/reports", "/reports/acquisition", "/organizations", `/organizations/${ORG_1}`, "/users", `/users/${USER_MULTI_ORG}`, "/activity"]) {
      const res = await fetch(`${baseUrl}/api/super-admin${path}`, {
        headers: { "X-Role": "SUPER_ADMIN" },
      });
      assert.equal(res.status, 403);
      assert.equal((await res.json()).code, "SUPER_ADMIN_REQUIRED");
    }
  });

  const unverified = makeHarness({
    sessionUserId: USER_UNVERIFIED,
    superAdminEmails: ["super@example.com", "unverified-super@example.com"],
  });
  await withServer(unverified.wrapper, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/super-admin/overview`);
    assert.equal(res.status, 403);
    assert.equal((await res.json()).code, "SUPER_ADMIN_REQUIRED");
  });
});

test("super-admin overview avoids double-counting multi-org users and returns accurate aggregates", async () => {
  const harness = makeHarness();
  await withServer(harness.wrapper, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/super-admin/overview`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.metrics.totalUsers, 3);
    assert.equal(data.metrics.usersWithPersonalWorkspace, 1);
    assert.equal(data.metrics.totalActiveOrganizations, 2);
    assert.equal(data.metrics.totalActiveMemberships, 3);
    assert.equal(data.metrics.totalPendingInvitations, 1);
    assert.deepEqual(data.metrics.aggregates, { professionals: 2, licenses: 1, certificates: 1 });
    assert.deepEqual(data.invitationStats, { pending: 1, accepted: 0, rejected: 1, expired: 0, revoked: 0 });
  });
});

test("super-admin organization and user views return grouped roles, counts, and no private certificate or googleId data", async () => {
  const harness = makeHarness();
  await withServer(harness.wrapper, async (baseUrl) => {
    const orgList = await fetch(`${baseUrl}/api/super-admin/organizations?q=Alpha`);
    assert.equal(orgList.status, 200);
    const orgListBody = await orgList.json();
    assert.equal(orgListBody.organizations.length, 1);
    assert.equal(orgListBody.organizations[0].activeMemberCount, 2);

    const orgDetail = await fetch(`${baseUrl}/api/super-admin/organizations/${ORG_1}`);
    assert.equal(orgDetail.status, 200);
    const orgDetailBody = await orgDetail.json();
    assert.equal(orgDetailBody.memberCounts.uniqueActiveUsers, 2);
    assert.equal(orgDetailBody.membersByRole.ORG_ADMIN.length, 1);
    assert.equal(orgDetailBody.membersByRole.OPERATIONS.length, 1);
    assert.equal(orgDetailBody.membersByRole.STAFF.length, 0);
    assert.deepEqual(orgDetailBody.aggregates, { professionals: 1, licenses: 1, certificates: 1 });
    assert.equal(JSON.stringify(orgDetailBody).includes("SECRET-99"), false);

    const userList = await fetch(`${baseUrl}/api/super-admin/users?q=Multi`);
    assert.equal(userList.status, 200);
    const userListBody = await userList.json();
    assert.equal(userListBody.users.length, 1);
    assert.equal(userListBody.users[0].activeMembershipCount, 2);
    assert.equal(JSON.stringify(userListBody).includes("g-2"), false);

    const userDetail = await fetch(`${baseUrl}/api/super-admin/users/${USER_ADMIN}`);
    assert.equal(userDetail.status, 200);
    const userDetailBody = await userDetail.json();
    assert.equal(userDetailBody.personalWorkspace.id, WS_PERSONAL_1);
    assert.equal(userDetailBody.organizations.length, 1);

    const activity = await fetch(`${baseUrl}/api/super-admin/activity?limit=10`);
    assert.equal(activity.status, 200);
    assert.ok((await activity.json()).events.length > 0);

    // Read-only enforcement: mutations are not mounted
    const mutation = await fetch(`${baseUrl}/api/super-admin/organizations/${ORG_1}`, {
      method: "DELETE",
      headers: { Origin: ORIGIN },
    });
    assert.equal(mutation.status, 404);
  });
});

test("super-admin reports compute growth, workspace, compliance, expiry, training, and invitation metrics accurately without PII", async () => {
  const fixedNow = new Date("2026-06-15T12:00:00.000Z");
  const dayMs = 24 * 60 * 60 * 1000;
  const daysAgo = (d) => new Date(fixedNow.getTime() - d * dayMs);
  const utcDay = (offsetDays) => new Date(Date.UTC(2026, 5, 15 + offsetDays));

  const users = [
    { _id: USER_ADMIN, email: "super@example.com", createdAt: daysAgo(2) },
    { _id: USER_MULTI_ORG, email: "member@example.com", createdAt: daysAgo(15) },
    { _id: USER_UNVERIFIED, email: "old@example.com", createdAt: daysAgo(45) },
  ];
  const organizations = [
    { _id: ORG_1, status: "ACTIVE", createdAt: daysAgo(5) },
    { _id: ORG_2, status: "INACTIVE", createdAt: daysAgo(20) },
  ];
  const memberships = [
    { _id: new mongoose.Types.ObjectId(), createdAt: daysAgo(1) },
    { _id: new mongoose.Types.ObjectId(), createdAt: daysAgo(10) },
  ];
  const workspaces = [
    { _id: WS_PERSONAL_1, type: "PERSONAL", status: "ACTIVE" },
    { _id: new mongoose.Types.ObjectId(), type: "PERSONAL", status: "INACTIVE" },
    { _id: ORG_1, type: "ORGANIZATION", status: "ACTIVE" },
    { _id: ORG_2, type: "ORGANIZATION", status: "PROVISIONING" },
  ];
  const invitations = [
    { _id: new mongoose.Types.ObjectId(), status: "PENDING", expiresAt: daysAgo(-3), createdAt: daysAgo(1) },
    { _id: new mongoose.Types.ObjectId(), status: "ACCEPTED", expiresAt: daysAgo(-3), createdAt: daysAgo(3) },
    { _id: new mongoose.Types.ObjectId(), status: "ACCEPTED", expiresAt: daysAgo(-3), createdAt: daysAgo(12) },
    { _id: new mongoose.Types.ObjectId(), status: "EXPIRED", expiresAt: daysAgo(1), createdAt: daysAgo(40) },
  ];
  const professionals = [
    { _id: new mongoose.Types.ObjectId(), status: "ACTIVE" },
    { _id: new mongoose.Types.ObjectId(), status: "INACTIVE" },
  ];
  const licenses = [
    { _id: new mongoose.Types.ObjectId(), status: "ACTIVE", expiryDate: utcDay(-1), licenseNumber: "SECRET-LIC-1" },
    { _id: new mongoose.Types.ObjectId(), status: "PENDING_RENEWAL", expiryDate: utcDay(0), licenseNumber: "SECRET-LIC-2" },
    { _id: new mongoose.Types.ObjectId(), status: "ACTIVE", expiryDate: utcDay(30) },
    { _id: new mongoose.Types.ObjectId(), status: "ACTIVE", expiryDate: utcDay(31) },
    { _id: new mongoose.Types.ObjectId(), status: "INACTIVE", expiryDate: utcDay(-5) },
  ];
  const certificates = [
    { _id: new mongoose.Types.ObjectId(), status: "ACTIVE", expiryDate: utcDay(-2), certificateNumber: "SECRET-CERT-1" },
    { _id: new mongoose.Types.ObjectId(), status: "ACTIVE", expiryDate: utcDay(15) },
    { _id: new mongoose.Types.ObjectId(), status: "ACTIVE", expiryDate: null },
    { _id: new mongoose.Types.ObjectId(), status: "INACTIVE", expiryDate: utcDay(5) },
  ];
  const courses = [
    { _id: new mongoose.Types.ObjectId(), status: "ACTIVE" },
    { _id: new mongoose.Types.ObjectId(), status: "ACTIVE" },
    { _id: new mongoose.Types.ObjectId(), status: "INACTIVE" },
  ];
  const assignments = [
    { _id: new mongoose.Types.ObjectId(), status: "NOT_STARTED" },
    { _id: new mongoose.Types.ObjectId(), status: "IN_PROGRESS" },
    { _id: new mongoose.Types.ObjectId(), status: "COMPLETED" },
    { _id: new mongoose.Types.ObjectId(), status: "COMPLETED" },
    { _id: new mongoose.Types.ObjectId(), status: "CANCELLED" },
  ];

  const service = createPlatformAdminService({
    userModel: makeQueryModel(users),
    organizationModel: makeQueryModel(organizations),
    membershipModel: makeQueryModel(memberships),
    workspaceModel: makeQueryModel(workspaces),
    invitationModel: makeQueryModel(invitations),
    professionalModel: makeQueryModel(professionals),
    licenseModel: makeQueryModel(licenses),
    certificateModel: makeQueryModel(certificates),
    courseModel: makeQueryModel(courses),
    courseAssignmentModel: makeQueryModel(assignments),
    now: () => fixedNow,
  });

  const report = await service.getReports();
  assert.deepEqual(report.growth.last7Days, { users: 1, organizations: 1, memberships: 1, invitations: 2 });
  assert.deepEqual(report.growth.last30Days, { users: 2, organizations: 2, memberships: 2, invitations: 3 });
  assert.deepEqual(report.workspaces.personal, { total: 2, active: 1, inactive: 1, provisioning: 0 });
  assert.deepEqual(report.workspaces.organization, { total: 2, active: 1, inactive: 0, provisioning: 1 });
  assert.deepEqual(report.compliance.professionals, { total: 2, active: 1, inactive: 1 });
  assert.deepEqual(report.compliance.licenses, { total: 5, active: 3, pendingRenewal: 1, inactive: 1, expired: 1, expiringWithin30Days: 2 });
  assert.deepEqual(report.compliance.certificates, { total: 4, active: 3, inactive: 1, expired: 1, expiringWithin30Days: 1 });
  assert.deepEqual(report.training.courses, { total: 3, active: 2, inactive: 1 });
  assert.deepEqual(report.training.assignments, { total: 5, notStarted: 1, inProgress: 1, completed: 2, cancelled: 1, completionRate: 50 });
  assert.deepEqual(report.invitations, { total: 4, pending: 1, accepted: 2, rejected: 0, expired: 1, revoked: 0, acceptanceRate: 50 });

  const serialized = JSON.stringify(report);
  assert.equal(serialized.includes("SECRET-LIC-1"), false);
  assert.equal(serialized.includes("SECRET-CERT-1"), false);
  assert.equal(serialized.includes("super@example.com"), false);

  // Backward compatibility when course models are omitted
  const legacyService = createPlatformAdminService({
    userModel: makeQueryModel(users),
    organizationModel: makeQueryModel(organizations),
    membershipModel: makeQueryModel(memberships),
    workspaceModel: makeQueryModel(workspaces),
    invitationModel: makeQueryModel(invitations),
    professionalModel: makeQueryModel(professionals),
    licenseModel: makeQueryModel(licenses),
    certificateModel: makeQueryModel(certificates),
    now: () => fixedNow,
  });
  const legacyReport = await legacyService.getReports();
  assert.deepEqual(legacyReport.training, {
    courses: { total: 0, active: 0, inactive: 0 },
    assignments: { total: 0, notStarted: 0, inProgress: 0, completed: 0, cancelled: 0, completionRate: 0 },
  });
});

test("super-admin daily acquisition reports compute UTC daily buckets, previous-day deltas, and date-range validation", async () => {
  const harness = makeHarness();
  await withServer(harness.wrapper, async (baseUrl) => {
    const invalidRange = await fetch(`${baseUrl}/api/super-admin/reports/acquisition?days=14`);
    assert.equal(invalidRange.status, 400);
    assert.equal((await invalidRange.json()).code, "INVALID_QUERY");

    const sevenDayRes = await fetch(`${baseUrl}/api/super-admin/reports/acquisition?days=7`);
    assert.equal(sevenDayRes.status, 200);
    const sevenDayBody = await sevenDayRes.json();
    assert.equal(sevenDayBody.source, "DATABASE_TIMESTAMPS");
    assert.equal(sevenDayBody.days, 7);
    assert.equal(sevenDayBody.series.length, 7);
  });

  const fixedNow = new Date("2026-06-15T15:30:00.000Z");
  let aggregateCalls = 0;
  const aggModel = (buckets) => ({
    async aggregate(pipeline) {
      aggregateCalls += 1;
      assert.ok(pipeline[0].$match.createdAt.$gte instanceof Date);
      assert.equal(pipeline[1].$group._id.$dateToString.timezone, "UTC");
      return Object.entries(buckets).map(([date, count]) => ({ _id: date, count }));
    },
  });

  const service = createPlatformAdminService({
    userModel: aggModel({
      "2026-06-08": 3,
      "2026-06-09": 5,
      "2026-06-14": 2,
      "2026-06-15": 4,
    }),
    organizationModel: aggModel({
      "2026-06-08": 1,
      "2026-06-14": 3,
      "2026-06-15": 1,
    }),
    membershipModel: makeQueryModel([]),
    workspaceModel: makeQueryModel([]),
    invitationModel: makeQueryModel([]),
    now: () => fixedNow,
  });

  const acquisition = await service.getDailyAcquisition({ days: 7 });
  assert.equal(aggregateCalls, 2);
  assert.equal(acquisition.series.length, 7);
  assert.equal(acquisition.series[0].date, "2026-06-09");
  assert.equal(acquisition.series[0].users, 5);
  assert.equal(acquisition.series[0].previousDayUsers, 3);
  assert.equal(acquisition.series[0].usersDelta, 2);
  assert.equal(acquisition.series[0].organizations, 0);
  assert.equal(acquisition.series[0].previousDayOrganizations, 1);
  assert.equal(acquisition.series[0].organizationsDelta, -1);

  assert.deepEqual(acquisition.totals, {
    users: 11,
    organizations: 4,
    todayUsers: 4,
    previousDayUsers: 2,
    usersDayOverDayDelta: 2,
    todayOrganizations: 1,
    previousDayOrganizations: 3,
    organizationsDayOverDayDelta: -2,
  });
  assert.equal(JSON.stringify(acquisition).includes("@"), false);
});
