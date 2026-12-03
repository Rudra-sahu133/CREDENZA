import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createInvitationService } from "../services/invitation.service.js";

const ORG_ID = "507f1f77bcf86cd799439011";
const ADMIN_ID = "507f1f77bcf86cd799439012";
const INVITATION_ID = "507f1f77bcf86cd799439013";
const INVITEE_ID = "507f1f77bcf86cd799439014";
const now = () => new Date("2026-12-01T00:00:00Z");

function fixture({ user = { _id: INVITEE_ID, email: "invitee@example.com", emailVerified: true }, emailMode = "local-outbox" } = {}) {
  const invitations = [];
  const memberships = [];
  const sent = [];
  let lock = null;
  let invitationSequence = 0;
  let membershipSequence = 0;
  const organization = { _id: ORG_ID, name: "Northstar", status: "ACTIVE" };

  const invitationModel = {
    async updateMany(filter, update) {
      let modifiedCount = 0;
      for (const item of invitations) if (item.organization === filter.organization && item.email === filter.email && item.status === "PENDING" && item.expiresAt <= filter.expiresAt.$lte) {
        Object.assign(item, update.$set); modifiedCount++;
      }
      return { modifiedCount };
    },
    async create(data) {
      if (invitations.some((item) => item.organization === data.organization && item.email === data.email && item.status === "PENDING")) {
        throw Object.assign(new Error("duplicate"), { code: 11000, keyPattern: { organization: 1, email: 1 } });
      }
      const item = { _id: INVITATION_ID + (++invitationSequence).toString(16).padStart(2, "0"), ...data, createdAt: now() };
      invitations.push(item);
      return item;
    },
    findOne(filter) {
      const item = invitations.find((entry) => Object.entries(filter).every(([key, value]) => {
        if (value && typeof value === "object" && "$gt" in value) return entry[key] > value.$gt;
        return String(entry[key]) === String(value);
      })) ?? null;
      return { select: async () => item };
    },
    async updateOne(filter, update) {
      const item = invitations.find((entry) => Object.entries(filter).every(([key, value]) => {
        if (value && typeof value === "object" && "$gt" in value) return entry[key] > value.$gt;
        if (value && typeof value === "object" && "$lte" in value) return entry[key] <= value.$lte;
        return String(entry[key]) === String(value);
      }));
      if (!item) return { matchedCount: 0 };
      Object.assign(item, update.$set);
      return { matchedCount: 1 };
    },
    async deleteOne(filter) {
      const index = invitations.findIndex((entry) => entry._id === filter._id && entry.status === filter.status);
      if (index < 0) return { deletedCount: 0 };
      invitations.splice(index, 1);
      return { deletedCount: 1 };
    },
    find(filter) {
      const entries = invitations.filter((entry) => entry.organization === filter.organization);
      return { sort: async () => entries };
    },
  };

  const membershipModel = {
    async findOne(filter) {
      return memberships.find((entry) => Object.entries(filter).every(([key, value]) => String(entry[key]) === String(value))) ?? null;
    },
    async create(data) {
      if (memberships.some((entry) => entry.user === data.user && entry.organization === data.organization)) throw Object.assign(new Error("duplicate"), { code: 11000 });
      const entry = { _id: "507f1f77bcf86cd7994390aa" + (++membershipSequence).toString(16), ...data };
      memberships.push(entry);
      return entry;
    },
    async updateOne(filter, update) {
      const entry = memberships.find((item) => Object.entries(filter).every(([key, value]) => String(item[key]) === String(value)));
      if (!entry) return { matchedCount: 0 };
      Object.assign(entry, update.$set);
      return { matchedCount: 1 };
    },
    async deleteOne(filter) {
      const index = memberships.findIndex((entry) => entry._id === filter._id && entry.status === filter.status);
      if (index < 0) return { deletedCount: 0 };
      memberships.splice(index, 1);
      return { deletedCount: 1 };
    },
  };

  const organizationModel = {
    async findOne(filter) { return String(filter._id) === String(ORG_ID) && filter.status === "ACTIVE" ? organization : null; },
    async findOneAndUpdate(_filter, update) {
      if (lock && lock.expiresAt > now()) return null;
      lock = update.$set.membershipMutationLock;
      return organization;
    },
    async exists(filter) { return lock?.token === filter["membershipMutationLock.token"] && lock.expiresAt > filter["membershipMutationLock.expiresAt"].$gt; },
    async updateOne(filter, update) {
      if (lock?.token !== filter["membershipMutationLock.token"]) return { matchedCount: 0 };
      lock = update.$set.membershipMutationLock;
      return { matchedCount: 1 };
    },
  };
  const userModel = { async findOne() { return user; } };
  const emailService = {
    assertAvailable() {
      if (emailMode !== "local-outbox") throw Object.assign(new Error("email unavailable"), { status: 503, code: "EMAIL_TRANSPORT_UNAVAILABLE" });
    },
    async sendInvitation(message) { sent.push(message); return { delivery: "development-outbox" }; },
  };
  const service = createInvitationService({ invitationModel, membershipModel, userModel, organizationModel, emailService, frontendUrl: "http://localhost:3000", now });
  return { service, invitations, memberships, sent, organization, user };
}

test("invitation creation normalizes email and stores only a hash of its secure token", async () => {
  const f = fixture();
  const result = await f.service.create({ organization: f.organization, inviter: { _id: ADMIN_ID }, body: { email: " PERSON@Example.com ", role: "staff" } });
  const token = new URL(f.sent[0].invitationUrl).searchParams.get("token");
  assert.equal(result.invitation.email, "person@example.com");
  assert.equal(result.invitation.role, "STAFF");
  assert.equal(f.invitations[0].tokenHash, createHash("sha256").update(token).digest("hex"));
  assert.equal(JSON.stringify(f.invitations).includes(token), false);
});

test("duplicate pending invitations and active memberships are rejected", async () => {
  const f = fixture();
  const input = { organization: f.organization, inviter: { _id: ADMIN_ID }, body: { email: "invitee@example.com", role: "STAFF" } };
  await f.service.create(input);
  await assert.rejects(f.service.create(input), { status: 409, code: "INVITATION_ALREADY_EXISTS" });
  f.memberships.push({ user: INVITEE_ID, organization: ORG_ID, status: "ACTIVE" });
  await assert.rejects(f.service.create({ ...input, body: { email: "member@example.com", role: "STAFF" } }), { status: 409, code: "MEMBERSHIP_ALREADY_EXISTS" });
});

test("invitation email cannot be reported successful without configured delivery", async () => {
  const f = fixture({ emailMode: "unconfigured" });
  await assert.rejects(f.service.create({ organization: f.organization, inviter: { _id: ADMIN_ID }, body: { email: "invitee@example.com", role: "STAFF" } }), { status: 503, code: "EMAIL_TRANSPORT_UNAVAILABLE" });
  assert.equal(f.invitations.length, 0);
});

test("invalid, expired, and mismatched invitation tokens are rejected", async () => {
  const f = fixture();
  await assert.rejects(f.service.accept({ user: { ...f.user, emailVerified: true }, token: "bad" }), { status: 400 });
  await f.service.create({ organization: f.organization, inviter: { _id: ADMIN_ID }, body: { email: "invitee@example.com", role: "STAFF" } });
  const token = new URL(f.sent[0].invitationUrl).searchParams.get("token");
  await assert.rejects(f.service.accept({ user: { _id: INVITEE_ID, email: "other@example.com", emailVerified: true }, token }), { status: 403, code: "INVITATION_EMAIL_MISMATCH" });
  f.invitations[0].expiresAt = new Date("2026-11-30T00:00:00Z");
  await assert.rejects(f.service.accept({ user: f.user, token }), { status: 410, code: "INVITATION_EXPIRED" });
  assert.equal(f.invitations[0].status, "EXPIRED");
});

test("acceptance creates one active membership and is idempotent for existing active members", async () => {
  const f = fixture();
  await f.service.create({ organization: f.organization, inviter: { _id: ADMIN_ID }, body: { email: "invitee@example.com", role: "OPERATIONS" } });
  const token = new URL(f.sent[0].invitationUrl).searchParams.get("token");
  const session = {};
  const result = await f.service.accept({ user: f.user, token, session });
  assert.equal(result.membership.role, "OPERATIONS");
  assert.equal(result.membership.status, "ACTIVE");
  assert.equal(session.activeOrganizationId, ORG_ID);
  assert.equal(f.invitations[0].status, "ACCEPTED");
  assert.equal(f.memberships.length, 1);
  await assert.rejects(f.service.accept({ user: f.user, token, session }), { status: 409, code: "INVITATION_NOT_PENDING" });
});

test("resend rotates token, revoke ends pending invitation, and lists stay organization-scoped", async () => {
  const f = fixture();
  await f.service.create({ organization: f.organization, inviter: { _id: ADMIN_ID }, body: { email: "invitee@example.com", role: "STAFF" } });
  const firstToken = new URL(f.sent[0].invitationUrl).searchParams.get("token");
  const invitationId = f.invitations[0]._id;
  await f.service.resend({ organization: f.organization, invitationId });
  const secondToken = new URL(f.sent[1].invitationUrl).searchParams.get("token");
  assert.notEqual(firstToken, secondToken);
  assert.notEqual(f.invitations[0].tokenHash, createHash("sha256").update(firstToken).digest("hex"));
  assert.equal((await f.service.list("another-organization")).invitations.length, 0);
  await assert.rejects(f.service.resend({ organization: { ...f.organization, _id: "another-organization" }, invitationId }), { status: 404 });
  await assert.rejects(f.service.revoke({ organizationId: "another-organization", invitationId }), { status: 404 });
  await f.service.revoke({ organizationId: ORG_ID, invitationId });
  assert.equal(f.invitations[0].status, "REVOKED");
});
