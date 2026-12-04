import { createHash, randomBytes } from "node:crypto";
import { AppError } from "../../../utils/app-error.js";
import { withOrganizationMutationLock } from "../../organizations/services/organization-lock.service.js";
import { normalizeInvitationEmail, validateCreateInvitationBody, validateInvitationToken } from "../validators/invitation.validators.js";

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const tokenHash = (token) => createHash("sha256").update(token, "utf8").digest("hex");
const tokenValue = () => randomBytes(32).toString("base64url");

function invitationView(invitation) {
  return {
    id: String(invitation._id),
    email: invitation.email,
    role: invitation.role,
    status: invitation.status,
    expiresAt: invitation.expiresAt,
    acceptedAt: invitation.acceptedAt ?? null,
    rejectedAt: invitation.rejectedAt ?? null,
    createdAt: invitation.createdAt,
  };
}

function inboxInvitationView(invitation, organization) {
  return {
    id: String(invitation._id),
    organization: {
      id: String(organization._id),
      name: organization.name,
      slug: organization.slug,
    },
    email: invitation.email,
    role: invitation.role,
    status: invitation.status,
    expiresAt: invitation.expiresAt,
    createdAt: invitation.createdAt,
  };
}

function conflict(error) {
  if (error?.code !== 11000) return null;
  const fields = Object.keys(error.keyPattern ?? {});
  return fields.includes("organization") && fields.includes("email")
    ? new AppError(409, "A pending invitation already exists for this email.", "INVITATION_ALREADY_EXISTS")
    : new AppError(409, "This invitation conflicts with an existing record.", "INVITATION_CONFLICT");
}

export function createInvitationService({ invitationModel, membershipModel, userModel, organizationModel, emailService, frontendUrl, now = () => new Date() }) {
  function invitationUrl(token) {
    const url = new URL("/invitations/accept", frontendUrl);
    url.searchParams.set("token", token);
    return url.toString();
  }

  async function send(invitation, token, organizationName) {
    return emailService.sendInvitation({
      invitationId: invitation._id,
      email: invitation.email,
      organizationName: organizationName ?? "your organization",
      role: invitation.role,
      invitationUrl: invitationUrl(token),
      expiresAt: invitation.expiresAt,
    });
  }

  async function getInvitationForToken(token) {
    const hash = tokenHash(validateInvitationToken(token));
    const invitation = await invitationModel.findOne({ tokenHash: hash }).select("+tokenHash");
    if (!invitation) throw new AppError(400, "Invitation token is invalid or no longer available.", "INVITATION_INVALID");
    if (invitation.status !== "PENDING") throw new AppError(409, "This invitation is no longer pending.", "INVITATION_NOT_PENDING");
    if (invitation.expiresAt <= now()) {
      await invitationModel.updateOne({ _id: invitation._id, status: "PENDING" }, { $set: { status: "EXPIRED" } });
      throw new AppError(410, "This invitation has expired.", "INVITATION_EXPIRED");
    }
    return { invitation, hash };
  }

  function assertVerifiedUserEmail(user, actionDescription) {
    if (user?.emailVerified !== true) {
      throw new AppError(403, `A verified Google email is required to ${actionDescription}.`, "VERIFIED_EMAIL_REQUIRED");
    }
    return normalizeInvitationEmail(user.email);
  }

  async function acceptPendingInvitation({ user, invitation, tokenHashFilter }) {
    const organization = await organizationModel.findOne({ _id: invitation.organization, status: "ACTIVE" });
    if (!organization) throw new AppError(404, "The invited organization is unavailable.");

    const statusFilter = { _id: invitation._id, status: "PENDING", expiresAt: { $gt: now() }, ...tokenHashFilter };

    return withOrganizationMutationLock(organizationModel, organization._id, async ({ assertOwned }) => {
      const existing = await membershipModel.findOne({ user: user._id, organization: organization._id });
      if (existing?.status === "ACTIVE") {
        const accepted = await invitationModel.updateOne(
          statusFilter,
          { $set: { status: "ACCEPTED", acceptedAt: now() } },
        );
        if (accepted.matchedCount !== 1) throw new AppError(409, "Invitation changed during acceptance.", "INVITATION_CHANGED");
        return { organization: { id: String(organization._id), name: organization.name }, membership: { id: String(existing._id), role: existing.role, status: existing.status }, alreadyMember: true };
      }
      if (existing) throw new AppError(409, "An inactive membership already exists. Ask an Organization Admin to reactivate it.", "MEMBERSHIP_INACTIVE");

      let membership;
      try {
        membership = await membershipModel.create({
          user: user._id,
          organization: organization._id,
          role: invitation.role,
          status: "PROVISIONING",
          joinedAt: now(),
        });
      } catch (error) {
        if (error?.code === 11000) throw new AppError(409, "A membership already exists for this organization.", "MEMBERSHIP_ALREADY_EXISTS");
        throw error;
      }

      try {
        await assertOwned();
        const accepted = await invitationModel.updateOne(
          statusFilter,
          { $set: { status: "ACCEPTED", acceptedAt: now() } },
        );
        if (accepted.matchedCount !== 1) throw new AppError(409, "Invitation changed during acceptance.", "INVITATION_CHANGED");
        const activated = await membershipModel.updateOne(
          { _id: membership._id, status: "PROVISIONING" },
          { $set: { status: "ACTIVE" } },
        );
        if (activated.matchedCount !== 1) throw new AppError(500, "Membership setup could not be completed.");
        return { organization: { id: String(organization._id), name: organization.name }, membership: { id: String(membership._id), role: membership.role, status: "ACTIVE" }, alreadyMember: false };
      } catch (error) {
        const removed = await membershipModel.deleteOne({ _id: membership._id, status: "PROVISIONING" }).catch(() => ({ deletedCount: 0 }));
        if (removed.deletedCount === 1) {
          await invitationModel.updateOne(
            { _id: invitation._id, status: "ACCEPTED", ...tokenHashFilter },
            { $set: { status: "PENDING", acceptedAt: null } },
          ).catch(() => {});
        }
        throw error;
      }
    });
  }

  async function getPendingInboxInvitation(user, invitationId, actionDescription) {
    const email = assertVerifiedUserEmail(user, actionDescription);
    const invitation = await invitationModel.findOne({ _id: invitationId });
    if (!invitation) throw new AppError(404, "Invitation not found.", "INVITATION_NOT_FOUND");
    if (invitation.email !== email) {
      throw new AppError(403, "Sign in with the email address this invitation was sent to.", "INVITATION_EMAIL_MISMATCH");
    }
    if (invitation.status !== "PENDING") {
      throw new AppError(409, "This invitation is no longer pending.", "INVITATION_NOT_PENDING");
    }
    if (invitation.expiresAt <= now()) {
      await invitationModel.updateOne({ _id: invitation._id, status: "PENDING" }, { $set: { status: "EXPIRED" } });
      throw new AppError(410, "This invitation has expired.", "INVITATION_EXPIRED");
    }
    return { invitation, email };
  }

  return {
    async create({ organization, inviter, body }) {
      emailService.assertAvailable();
      const { email, role } = validateCreateInvitationBody(body);
      const invitedUser = await userModel.findOne({ email });
      if (invitedUser) {
        const membership = await membershipModel.findOne({ user: invitedUser._id, organization: organization._id, status: "ACTIVE" });
        if (membership) throw new AppError(409, "This person is already an active organization member.", "MEMBERSHIP_ALREADY_EXISTS");
      }

      const currentTime = now();
      await invitationModel.updateMany(
        { organization: organization._id, email, status: "PENDING", expiresAt: { $lte: currentTime } },
        { $set: { status: "EXPIRED" } },
      );

      const token = tokenValue();
      const expiresAt = new Date(currentTime.getTime() + INVITATION_TTL_MS);
      let invitation;
      try {
        invitation = await invitationModel.create({
          organization: organization._id,
          email,
          role,
          tokenHash: tokenHash(token),
          invitedBy: inviter._id,
          status: "PENDING",
          expiresAt,
        });
      } catch (error) { throw conflict(error) ?? error; }

      try {
        const sent = await send(invitation, token, organization.name);
        return { invitation: invitationView(invitation), delivery: sent.delivery };
      } catch (error) {
        try {
          const removed = await invitationModel.deleteOne({ _id: invitation._id, status: "PENDING" });
          if (removed.deletedCount !== 1) {
            await invitationModel.updateOne({ _id: invitation._id, status: "PENDING" }, { $set: { status: "REVOKED" } });
          }
        } catch {
          console.error("Invitation delivery compensation was incomplete.");
        }
        throw error;
      }
    },

    async list(organizationId) {
      await invitationModel.updateMany(
        { organization: organizationId, status: "PENDING", expiresAt: { $lte: now() } },
        { $set: { status: "EXPIRED" } },
      );
      const invitations = await invitationModel.find({ organization: organizationId }).sort({ createdAt: -1 });
      return { invitations: invitations.map(invitationView) };
    },

    async resend({ organization, invitationId }) {
      emailService.assertAvailable();
      const invitation = await invitationModel.findOne({ _id: invitationId, organization: organization._id }).select("+tokenHash");
      if (!invitation) throw new AppError(404, "Invitation not found.");
      if (invitation.status !== "PENDING") throw new AppError(409, "Only pending invitations can be resent.", "INVITATION_NOT_PENDING");
      const currentTime = now();
      if (invitation.expiresAt <= currentTime) {
        await invitationModel.updateOne({ _id: invitation._id, status: "PENDING" }, { $set: { status: "EXPIRED" } });
        throw new AppError(410, "This invitation has expired.", "INVITATION_EXPIRED");
      }

      const oldHash = invitation.tokenHash;
      const oldExpiry = invitation.expiresAt;
      const token = tokenValue();
      const expiresAt = new Date(currentTime.getTime() + INVITATION_TTL_MS);
      const result = await invitationModel.updateOne(
        { _id: invitation._id, organization: organization._id, status: "PENDING", tokenHash: oldHash, expiresAt: { $gt: currentTime } },
        { $set: { tokenHash: tokenHash(token), expiresAt } },
      );
      if (result.matchedCount !== 1) throw new AppError(409, "Invitation changed during this request. Please retry.", "INVITATION_CHANGED");

      invitation.expiresAt = expiresAt;
      try {
        const sent = await send(invitation, token, organization.name);
        return { invitation: invitationView(invitation), delivery: sent.delivery };
      } catch (error) {
        try {
          const restored = await invitationModel.updateOne(
            { _id: invitation._id, status: "PENDING", tokenHash: tokenHash(token) },
            { $set: { tokenHash: oldHash, expiresAt: oldExpiry } },
          );
          if (restored.matchedCount !== 1) console.error("Invitation resend compensation was incomplete.");
        } catch {
          console.error("Invitation resend compensation was incomplete.");
        }
        throw error;
      }
    },

    async revoke({ organizationId, invitationId }) {
      const result = await invitationModel.updateOne(
        { _id: invitationId, organization: organizationId, status: "PENDING" },
        { $set: { status: "REVOKED" } },
      );
      if (result.matchedCount !== 1) throw new AppError(404, "Pending invitation not found.");
      return { invitation: { id: String(invitationId), status: "REVOKED" } };
    },

    async accept({ user, token, session }) {
      const email = assertVerifiedUserEmail(user, "accept an invitation");
      const { invitation, hash } = await getInvitationForToken(token);
      if (email !== invitation.email) {
        throw new AppError(403, "Sign in with the email address this invitation was sent to.", "INVITATION_EMAIL_MISMATCH");
      }
      const result = await acceptPendingInvitation({ user, invitation, tokenHashFilter: { tokenHash: hash } });
      session.activeOrganizationId = result.organization.id;
      return result;
    },

    async listInbox({ user }) {
      const email = assertVerifiedUserEmail(user, "view your invitation inbox");
      const currentTime = now();
      await invitationModel.updateMany(
        { email, status: "PENDING", expiresAt: { $lte: currentTime } },
        { $set: { status: "EXPIRED" } },
      );
      const pending = await invitationModel.find({ email, status: "PENDING" }).sort({ createdAt: -1 });
      if (!pending.length) return { invitations: [] };

      const orgIds = [...new Set(pending.map((item) => item.organization))];
      const organizations = await organizationModel.find({ _id: { $in: orgIds }, status: "ACTIVE" });
      const orgById = new Map(organizations.map((org) => [String(org._id), org]));

      const invitations = pending
        .map((item) => {
          const organization = orgById.get(String(item.organization));
          return organization ? inboxInvitationView(item, organization) : null;
        })
        .filter(Boolean);
      return { invitations };
    },

    async acceptFromInbox({ user, invitationId }) {
      const { invitation, email } = await getPendingInboxInvitation(user, invitationId, "accept an invitation");
      return acceptPendingInvitation({ user, invitation, tokenHashFilter: { email } });
    },

    async rejectFromInbox({ user, invitationId }) {
      const { invitation, email } = await getPendingInboxInvitation(user, invitationId, "reject an invitation");
      const rejectedAt = now();
      const updated = await invitationModel.updateOne(
        { _id: invitation._id, email, status: "PENDING", expiresAt: { $gt: rejectedAt } },
        { $set: { status: "REJECTED", rejectedAt } },
      );
      if (updated.matchedCount !== 1) {
        throw new AppError(409, "Invitation changed during this request. Please retry.", "INVITATION_CHANGED");
      }
      return { invitation: { id: String(invitation._id), status: "REJECTED", rejectedAt } };
    },
  };
}
