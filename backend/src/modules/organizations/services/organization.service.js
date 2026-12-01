import { AppError } from "../../../utils/app-error.js";
import { validateCreateOrganizationBody } from "../validators/organization.validators.js";

function organizationView(organization) {
  return {
    id: String(organization._id ?? organization.id),
    name: organization.name,
    slug: organization.slug,
    industry: organization.industry ?? null,
    status: organization.status,
    createdAt: organization.createdAt,
  };
}

function membershipView(membership) {
  return {
    id: String(membership._id ?? membership.id),
    role: membership.role,
    status: membership.status,
    joinedAt: membership.joinedAt,
  };
}

function duplicateKeyError(error) {
  if (error?.code !== 11000) return null;
  const fields = Object.keys(error.keyPattern ?? {});

  if (fields.includes("slug")) {
    return new AppError(409, "An organization with this name already exists.", "SLUG_TAKEN");
  }
  if (fields.includes("createdBy")) {
    return new AppError(409, "You have already created an organization.", "ORGANIZATION_ALREADY_EXISTS");
  }
  if (fields.includes("user") && fields.includes("organization")) {
    return new AppError(409, "You already have a membership for this organization.", "MEMBERSHIP_EXISTS");
  }
  return new AppError(409, "This organization setup conflicts with an existing record.", "ORGANIZATION_CONFLICT");
}

export function createOrganizationService({ organizationModel, membershipModel }) {
  async function rollback({ organization, membership, userId }) {
    let membershipRemoved = !membership;

    if (organization) {
      try {
        await organizationModel.updateOne(
          { _id: organization._id },
          { $set: { status: "PROVISIONING" } },
        );
      } catch {
        // Keep cleanup best-effort and avoid logging database error details.
      }
    }

    if (membership) {
      try {
        const result = await membershipModel.deleteOne({ _id: membership._id, user: userId });
        membershipRemoved = result.deletedCount === 1;
        if (!membershipRemoved) {
          membershipRemoved = !(await membershipModel.findOne({ _id: membership._id, user: userId }));
        }
      } catch {
        membershipRemoved = false;
      }
    }

    if (organization && membershipRemoved) {
      try {
        await organizationModel.deleteOne({ _id: organization._id, createdBy: userId });
      } catch {
        console.error("Organization onboarding compensation was incomplete.");
        return false;
      }
    }

    if (organization && !membershipRemoved) {
      console.error("Organization onboarding compensation was incomplete.");
      return false;
    }
    return true;
  }

  return {
    async getCurrentForUser(userId) {
      const membership = await membershipModel.findOne({ user: userId, status: "ACTIVE" });
      if (!membership) return { organization: null, membership: null };

      const organization = await organizationModel.findOne({
        _id: membership.organization,
        status: "ACTIVE",
      });
      if (!organization) return { organization: null, membership: null };

      return {
        organization: organizationView(organization),
        membership: membershipView(membership),
      };
    },

    async createForUser(userId, body) {
      const input = validateCreateOrganizationBody(body);

      const currentMembership = await membershipModel.findOne({
        user: userId,
        status: { $in: ["PROVISIONING", "ACTIVE"] },
      });
      if (currentMembership) {
        const currentOrganization = await organizationModel.findOne({ _id: currentMembership.organization });
        if (currentOrganization?.status === "ACTIVE" && currentMembership.status === "ACTIVE") {
          throw new AppError(409, "You already belong to an organization.", "ORGANIZATION_ALREADY_EXISTS");
        }
        throw new AppError(409, "Organization setup is already in progress. Please retry shortly.", "ONBOARDING_IN_PROGRESS");
      }

      const previouslyCreated = await organizationModel.findOne({ createdBy: userId });
      if (previouslyCreated) {
        throw new AppError(
          409,
          previouslyCreated.status === "ACTIVE"
            ? "You have already created an organization."
            : "Organization setup is already in progress. Please retry shortly.",
          previouslyCreated.status === "ACTIVE" ? "ORGANIZATION_ALREADY_EXISTS" : "ONBOARDING_IN_PROGRESS",
        );
      }

      let organization;
      let membership;
      try {
        organization = await organizationModel.create({
          ...input,
          createdBy: userId,
          status: "PROVISIONING",
        });

        membership = await membershipModel.create({
          user: userId,
          organization: organization._id,
          role: "ORG_ADMIN",
          status: "PROVISIONING",
          joinedAt: new Date(),
        });

        const activatedOrganization = await organizationModel.updateOne(
          { _id: organization._id, status: "PROVISIONING" },
          { $set: { status: "ACTIVE" } },
        );
        if (activatedOrganization.matchedCount !== 1) {
          throw new AppError(500, "Organization setup could not be completed.");
        }

        const activatedMembership = await membershipModel.updateOne(
          { _id: membership._id, status: "PROVISIONING" },
          { $set: { status: "ACTIVE" } },
        );
        if (activatedMembership.matchedCount !== 1) {
          throw new AppError(500, "Organization setup could not be completed.");
        }

        organization.status = "ACTIVE";
        membership.status = "ACTIVE";
        return { organization: organizationView(organization), membership: membershipView(membership) };
      } catch (error) {
        const cleanupSucceeded = await rollback({ organization, membership, userId });
        if (!cleanupSucceeded) {
          throw new AppError(500, "Organization setup failed and requires cleanup. Please contact support.");
        }
        throw duplicateKeyError(error) ?? error;
      }
    },
  };
}
