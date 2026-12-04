import mongoose from "mongoose";
import { AppError } from "../../../utils/app-error.js";

const ORGANIZATION_ROLES = new Set(["ORG_ADMIN", "OPERATIONS", "STAFF"]);

function asObjectId(value, fieldName) {
  const text = String(value ?? "");
  if (!/^[a-f\d]{24}$/i.test(text)) {
    throw new AppError(400, `${fieldName} must be a valid ID.`, "INVALID_ID");
  }
  return new mongoose.Types.ObjectId(text);
}

function idEquals(left, right) {
  return left != null && right != null && String(left) === String(right);
}

function isPresent(value) {
  return value !== null && value !== undefined;
}

function denied() {
  return new AppError(404, "Workspace not found or access is unavailable.", "WORKSPACE_ACCESS_DENIED");
}

export function createWorkspaceAccessService({ workspaceModel, organizationModel, membershipModel }) {
  if (!workspaceModel || !organizationModel || !membershipModel) {
    throw new TypeError("workspaceModel, organizationModel, and membershipModel are required.");
  }

  return {
    async resolveWorkspaceAccess({ userId, workspaceId }) {
      const user = asObjectId(userId, "User ID");
      const id = asObjectId(workspaceId, "Workspace ID");
      const workspace = await workspaceModel.findOne({ _id: id });
      if (!workspace || workspace.status !== "ACTIVE") throw denied();

      if (workspace.type === "PERSONAL") {
        if (!idEquals(workspace.ownerUserId, user) || isPresent(workspace.organizationId)) throw denied();
        return {
          workspace,
          workspaceRole: "PERSONAL_OWNER",
          organization: null,
          membership: null,
        };
      }

      if (workspace.type !== "ORGANIZATION"
        || !idEquals(workspace._id, workspace.organizationId)
        || isPresent(workspace.ownerUserId)) {
        throw denied();
      }

      const [organization, membership] = await Promise.all([
        organizationModel.findOne({ _id: workspace.organizationId }),
        membershipModel.findOne({ user, organization: workspace.organizationId, status: "ACTIVE" }),
      ]);

      if (!organization
        || !idEquals(organization._id, workspace.organizationId)
        || organization.status !== "ACTIVE"
        || !membership
        || !idEquals(membership.user, user)
        || !idEquals(membership.organization, workspace.organizationId)
        || membership.status !== "ACTIVE"
        || !ORGANIZATION_ROLES.has(membership.role)) {
        throw denied();
      }

      return {
        workspace,
        workspaceRole: membership.role,
        organization,
        membership,
      };
    },
  };
}
