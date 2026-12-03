import { AppError } from "../utils/app-error.js";

function saveSession(session) {
  return new Promise((resolve, reject) => session.save((error) => error ? reject(error) : resolve()));
}

export function requireOrganizationMembership({ membershipModel, organizationModel }) {
  return async function organizationContext(req, res, next) {
    try {
      const userId = String(req.authenticatedUser._id ?? req.authenticatedUser.id);
      let membership;
      let organizationId = req.session.activeOrganizationId;

      if (organizationId) {
        membership = await membershipModel.findOne({ user: userId, organization: organizationId, status: "ACTIVE" });
        if (!membership) throw new AppError(403, "You do not have active access to this organization.", "ORGANIZATION_ACCESS_DENIED");
      } else {
        const memberships = await membershipModel.find({ user: userId, status: "ACTIVE" }).limit(2);
        if (!memberships.length) throw new AppError(403, "You do not belong to an active organization.", "ORGANIZATION_MEMBERSHIP_REQUIRED");
        if (memberships.length > 1) throw new AppError(409, "Select an active organization before continuing.", "ACTIVE_ORGANIZATION_REQUIRED");
        [membership] = memberships;
        organizationId = String(membership.organization);
        req.session.activeOrganizationId = organizationId;
        await saveSession(req.session);
      }

      const organization = await organizationModel.findOne({ _id: organizationId, status: "ACTIVE" });
      if (!organization) throw new AppError(403, "This organization is unavailable.", "ORGANIZATION_ACCESS_DENIED");

      req.organization = organization;
      req.organizationMembership = membership;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

export function requireOrganizationAdmin(req, _res, next) {
  if (req.organizationMembership?.role !== "ORG_ADMIN") {
    return next(new AppError(403, "Organization Admin access is required.", "ORG_ADMIN_REQUIRED"));
  }
  return next();
}
