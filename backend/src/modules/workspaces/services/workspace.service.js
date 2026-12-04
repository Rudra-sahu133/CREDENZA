import mongoose from "mongoose";
import { AppError } from "../../../utils/app-error.js";

const PERSONAL_COLLISION_RETRIES = 3;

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

function duplicateIndex(error, field, indexName) {
  if (error?.code !== 11000) return false;
  if (error.index === indexName || error.indexName === indexName) return true;
  if (error.keyPattern && Object.hasOwn(error.keyPattern, field)) return true;
  if (error.keyValue && Object.hasOwn(error.keyValue, field)) return true;
  return false;
}

function isIdDuplicate(error) {
  return error?.code === 11000 && (
    error.index === "_id_"
    || error.indexName === "_id_"
    || (error.keyPattern && Object.hasOwn(error.keyPattern, "_id"))
    || (error.keyValue && Object.hasOwn(error.keyValue, "_id"))
  );
}

function workspaceConflict() {
  return new AppError(409, "Workspace setup conflicts with an existing record.", "WORKSPACE_CONFLICT");
}

function validatePersonalRecord(workspace, ownerId) {
  if (!workspace
    || workspace.type !== "PERSONAL"
    || !idEquals(workspace.ownerUserId, ownerId)
    || isPresent(workspace.organizationId)) {
    throw new AppError(409, "Personal Workspace ownership is inconsistent.", "WORKSPACE_CONFLICT");
  }
  if (!["PROVISIONING", "ACTIVE", "INACTIVE"].includes(workspace.status)) throw workspaceConflict();
  return workspace;
}

function validateOrganizationRecord(workspace, organizationId) {
  if (!workspace
    || workspace.type !== "ORGANIZATION"
    || !idEquals(workspace._id, organizationId)
    || !idEquals(workspace.organizationId, organizationId)
    || isPresent(workspace.ownerUserId)) {
    throw new AppError(409, "Organization Workspace mapping conflicts with an existing record.", "WORKSPACE_MAPPING_CONFLICT");
  }
  if (!["PROVISIONING", "ACTIVE", "INACTIVE"].includes(workspace.status)) {
    throw new AppError(409, "Organization Workspace mapping conflicts with an existing record.", "WORKSPACE_MAPPING_CONFLICT");
  }
  return workspace;
}

function requireActiveOrganization(organization) {
  if (!organization) throw new AppError(404, "Organization not found.", "ORGANIZATION_NOT_FOUND");
  if (organization.status !== "ACTIVE") {
    throw new AppError(409, "Organization is not active.", "ORGANIZATION_NOT_ACTIVE");
  }
}

export function createWorkspaceService({ workspaceModel, userModel, organizationModel }) {
  if (!workspaceModel || !userModel || !organizationModel) {
    throw new TypeError("workspaceModel, userModel, and organizationModel are required.");
  }

  async function loadPersonalByOwner(ownerId) {
    return workspaceModel.findOne({ ownerUserId: ownerId });
  }

  async function finishPersonalProvisioning(workspace, ownerId) {
    validatePersonalRecord(workspace, ownerId);
    if (workspace.status === "INACTIVE") {
      throw new AppError(409, "Personal Workspace is inactive and requires support.", "PERSONAL_WORKSPACE_INACTIVE");
    }
    if (workspace.status === "ACTIVE") return workspace;

    let updateResult;
    try {
      updateResult = await workspaceModel.updateOne(
        {
          _id: workspace._id,
          type: "PERSONAL",
          ownerUserId: ownerId,
          status: "PROVISIONING",
          $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
        },
        { $set: { status: "ACTIVE" } },
      );
    } catch {
      throw new AppError(503, "Personal Workspace setup could not be completed. Please retry.", "WORKSPACE_PROVISIONING");
    }

    const current = await loadPersonalByOwner(ownerId);
    if (!current) throw workspaceConflict();
    validatePersonalRecord(current, ownerId);
    if (current.status === "INACTIVE") {
      throw new AppError(409, "Personal Workspace is inactive and requires support.", "PERSONAL_WORKSPACE_INACTIVE");
    }
    if (current.status === "ACTIVE") return current;
    if (updateResult?.matchedCount === 0 || current.status === "PROVISIONING") {
      throw new AppError(503, "Personal Workspace setup is still in progress. Please retry.", "WORKSPACE_PROVISIONING");
    }
    throw workspaceConflict();
  }

  async function loadOrganizationMapping(organizationId) {
    const [byId, byOrganization] = await Promise.all([
      workspaceModel.findOne({ _id: organizationId }),
      workspaceModel.findOne({ organizationId }),
    ]);

    if (byId && byOrganization && !idEquals(byId._id, byOrganization._id)) {
      throw new AppError(409, "Organization Workspace mapping conflicts with existing records.", "WORKSPACE_MAPPING_CONFLICT");
    }

    const workspace = byId ?? byOrganization;
    if (workspace) validateOrganizationRecord(workspace, organizationId);
    return workspace;
  }

  async function finishOrganizationProvisioning(workspace, organizationId) {
    validateOrganizationRecord(workspace, organizationId);
    if (workspace.status === "INACTIVE") {
      throw new AppError(409, "Organization Workspace is inactive.", "WORKSPACE_INACTIVE");
    }
    if (workspace.status === "ACTIVE") {
      const organization = await organizationModel.findOne({ _id: organizationId });
      requireActiveOrganization(organization);
      return workspace;
    }

    const organization = await organizationModel.findOne({ _id: organizationId });
    requireActiveOrganization(organization);

    let updateResult;
    try {
      updateResult = await workspaceModel.updateOne(
        {
          _id: organizationId,
          type: "ORGANIZATION",
          organizationId,
          status: "PROVISIONING",
          $or: [{ ownerUserId: null }, { ownerUserId: { $exists: false } }],
        },
        { $set: { status: "ACTIVE" } },
      );
    } catch {
      throw new AppError(503, "Organization Workspace setup could not be completed. Please retry.", "WORKSPACE_PROVISIONING");
    }

    const [current, currentOrganization] = await Promise.all([
      loadOrganizationMapping(organizationId),
      organizationModel.findOne({ _id: organizationId }),
    ]);
    requireActiveOrganization(currentOrganization);
    if (!current) throw workspaceConflict();
    validateOrganizationRecord(current, organizationId);
    if (current.status === "INACTIVE") {
      throw new AppError(409, "Organization Workspace is inactive.", "WORKSPACE_INACTIVE");
    }
    if (current.status === "ACTIVE") return current;
    if (updateResult?.matchedCount === 0 || current.status === "PROVISIONING") {
      throw new AppError(503, "Organization Workspace setup is still in progress. Please retry.", "WORKSPACE_PROVISIONING");
    }
    throw workspaceConflict();
  }

  return {
    async ensurePersonalWorkspace(userId) {
      const ownerId = asObjectId(userId, "User ID");
      const user = await userModel.findOne({ _id: ownerId });
      if (!user) throw new AppError(404, "User not found.", "USER_NOT_FOUND");

      const existing = await loadPersonalByOwner(ownerId);
      if (existing) return finishPersonalProvisioning(existing, ownerId);

      for (let attempt = 0; attempt < PERSONAL_COLLISION_RETRIES; attempt += 1) {
        const candidateId = new mongoose.Types.ObjectId();
        const collidingOrganization = await organizationModel.findOne({ _id: candidateId });
        if (collidingOrganization) continue;

        try {
          const created = await workspaceModel.create({
            _id: candidateId,
            type: "PERSONAL",
            status: "PROVISIONING",
            ownerUserId: ownerId,
            organizationId: null,
          });
          return finishPersonalProvisioning(created, ownerId);
        } catch (error) {
          if (error?.code !== 11000) throw error;

          const winner = await loadPersonalByOwner(ownerId);
          if (winner) return finishPersonalProvisioning(winner, ownerId);
          if (isIdDuplicate(error)) continue;
          if (duplicateIndex(error, "ownerUserId", "uniq_workspace_personal_owner")) throw workspaceConflict();
          throw workspaceConflict();
        }
      }

      throw workspaceConflict();
    },

    async ensureOrganizationWorkspace(organizationId) {
      const id = asObjectId(organizationId, "Organization ID");
      const organization = await organizationModel.findOne({ _id: id });
      requireActiveOrganization(organization);

      const existing = await loadOrganizationMapping(id);
      if (existing) return finishOrganizationProvisioning(existing, id);

      try {
        const created = await workspaceModel.create({
          _id: id,
          type: "ORGANIZATION",
          status: "PROVISIONING",
          ownerUserId: null,
          organizationId: id,
        });
        return finishOrganizationProvisioning(created, id);
      } catch (error) {
        if (error?.code !== 11000) throw error;

        const winner = await loadOrganizationMapping(id);
        if (winner) return finishOrganizationProvisioning(winner, id);
        if (duplicateIndex(error, "organizationId", "uniq_workspace_organization") || isIdDuplicate(error)) {
          throw new AppError(409, "Organization Workspace mapping conflicts with an existing record.", "WORKSPACE_MAPPING_CONFLICT");
        }
        throw workspaceConflict();
      }
    },

    async findWorkspaceById(workspaceId) {
      const id = asObjectId(workspaceId, "Workspace ID");
      const workspace = await workspaceModel.findOne({ _id: id });
      if (!workspace) throw new AppError(404, "Workspace not found.", "WORKSPACE_NOT_FOUND");
      return workspace;
    },
  };
}
