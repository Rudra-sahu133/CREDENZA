import { AppError } from "../../../utils/app-error.js";
import { withOrganizationMutationLock } from "../../organizations/services/organization-lock.service.js";

const ROLES = new Set(["ORG_ADMIN", "OPERATIONS", "STAFF"]);

function memberView(membership) {
  const user = membership.user && typeof membership.user === "object" ? membership.user : null;
  return {
    id: String(membership._id),
    user: user ? { id: String(user._id), name: user.name, email: user.email } : null,
    role: membership.role,
    status: membership.status,
    joinedAt: membership.joinedAt,
  };
}

export function createMembershipService({ membershipModel, organizationModel }) {
  return {
    async listForOrganization(organizationId) {
      const memberships = await membershipModel.find({ organization: organizationId }).populate("user", "name email").sort({ createdAt: 1 });
      return { memberships: memberships.map(memberView) };
    },

    async updateRole({ organizationId, membershipId, role }) {
      if (!ROLES.has(role)) throw new AppError(400, "Role must be ORG_ADMIN, OPERATIONS, or STAFF.");
      return withOrganizationMutationLock(organizationModel, organizationId, async ({ assertOwned }) => {
        const membership = await membershipModel.findOne({ _id: membershipId, organization: organizationId });
        if (!membership) throw new AppError(404, "Membership not found.");
        if (membership.status === "ACTIVE" && membership.role === "ORG_ADMIN" && role !== "ORG_ADMIN") {
          const activeAdmins = await membershipModel.countDocuments({ organization: organizationId, role: "ORG_ADMIN", status: "ACTIVE" });
          if (activeAdmins <= 1) throw new AppError(409, "An organization must retain at least one active Organization Admin.", "LAST_ORG_ADMIN");
        }
        await assertOwned();
        const result = await membershipModel.updateOne(
          { _id: membershipId, organization: organizationId, role: membership.role, status: membership.status },
          { $set: { role } },
        );
        if (result.matchedCount !== 1) throw new AppError(409, "Membership changed during this request. Please retry.", "MEMBERSHIP_CHANGED");
        return { membership: { id: String(membershipId), role, status: membership.status } };
      });
    },

    async updateStatus({ organizationId, membershipId, status }) {
      if (!["ACTIVE", "INACTIVE"].includes(status)) throw new AppError(400, "Status must be ACTIVE or INACTIVE.");
      return withOrganizationMutationLock(organizationModel, organizationId, async ({ assertOwned }) => {
        const membership = await membershipModel.findOne({ _id: membershipId, organization: organizationId });
        if (!membership) throw new AppError(404, "Membership not found.");
        if (membership.status === status) return { membership: { id: String(membershipId), role: membership.role, status } };
        if (membership.status === "ACTIVE" && membership.role === "ORG_ADMIN" && status === "INACTIVE") {
          const activeAdmins = await membershipModel.countDocuments({ organization: organizationId, role: "ORG_ADMIN", status: "ACTIVE" });
          if (activeAdmins <= 1) throw new AppError(409, "An organization must retain at least one active Organization Admin.", "LAST_ORG_ADMIN");
        }
        await assertOwned();
        const result = await membershipModel.updateOne(
          { _id: membershipId, organization: organizationId, role: membership.role, status: membership.status },
          { $set: { status } },
        );
        if (result.matchedCount !== 1) throw new AppError(409, "Membership changed during this request. Please retry.", "MEMBERSHIP_CHANGED");
        return { membership: { id: String(membershipId), role: membership.role, status } };
      });
    },
  };
}
