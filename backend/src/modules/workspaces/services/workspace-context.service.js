import mongoose from "mongoose";
import { AppError } from "../../../utils/app-error.js";

export const WORKSPACE_CONTEXT_VERSION = 1;

function objectId(value, field) {
  const text = String(value ?? "");
  if (!/^[a-f\d]{24}$/iu.test(text)) {
    throw new AppError(400, `${field} must be a valid ID.`, "INVALID_ID");
  }
  return new mongoose.Types.ObjectId(text);
}

function requireAuthenticatedUser(userId) {
  if (!userId) throw new AppError(401, "Authentication is required.", "AUTHENTICATION_REQUIRED");
  return objectId(userId, "User ID");
}

function requireActiveOrganizationAndMembership({ organization, membership, userId, organizationId }) {
  if (!organization || String(organization._id) !== String(organizationId) || organization.status !== "ACTIVE") {
    throw new AppError(404, "Organization is unavailable.", "ORGANIZATION_ACCESS_DENIED");
  }
  if (!membership
    || String(membership.user) !== String(userId)
    || String(membership.organization) !== String(organizationId)
    || membership.status !== "ACTIVE"
    || !["ORG_ADMIN", "OPERATIONS", "STAFF"].includes(membership.role)) {
    throw new AppError(404, "Organization is unavailable.", "ORGANIZATION_ACCESS_DENIED");
  }
}

function requireOrganizationWorkspaceMapping(workspace, organization, expectedOrganizationId = workspace?.organizationId) {
  if (!workspace
    || workspace.type !== "ORGANIZATION"
    || String(workspace._id) !== String(workspace.organizationId)
    || String(workspace._id) !== String(expectedOrganizationId)
    || !organization
    || String(organization._id) !== String(workspace.organizationId)
    || organization.status !== "ACTIVE") {
    throw new AppError(404, "Workspace not found or access is unavailable.", "WORKSPACE_ACCESS_DENIED");
  }
}

export function createWorkspaceProvisioningReadiness({
  nodeEnv = "development",
  workspaceProvisioningEnabled = false,
  workspaceIndexesReady = false,
} = {}) {
  const isReady = () => nodeEnv !== "production" || (workspaceProvisioningEnabled && workspaceIndexesReady);
  return {
    isReady,
    assertReady() {
      if (!isReady()) {
        throw new AppError(
          503,
          "Workspace provisioning is disabled until provisioning is enabled and index readiness is explicitly confirmed.",
          "WORKSPACE_PROVISIONING_DISABLED",
        );
      }
    },
  };
}

export function getWorkspaceSessionState(session) {
  const hasSessionObject = session !== null && (typeof session === "object" || typeof session === "function");
  if (hasSessionObject && !("workspaceContextVersion" in session)) {
    return { kind: "LEGACY", activeWorkspaceId: null, activeOrganizationId: session?.activeOrganizationId ?? null };
  }
  if (!hasSessionObject
    || !Object.hasOwn(session, "workspaceContextVersion")
    || session.workspaceContextVersion !== WORKSPACE_CONTEXT_VERSION) {
    return { kind: "INVALID", activeWorkspaceId: session?.activeWorkspaceId ?? null, activeOrganizationId: session?.activeOrganizationId ?? null };
  }
  if (!session.activeWorkspaceId) {
    return { kind: "WORKSPACE_AWARE_UNINITIALIZED", activeWorkspaceId: null, activeOrganizationId: session.activeOrganizationId ?? null };
  }
  return {
    kind: "WORKSPACE_AWARE_ACTIVE",
    activeWorkspaceId: session.activeWorkspaceId,
    activeOrganizationId: session.activeOrganizationId ?? null,
  };
}

function sessionFieldsFor(context) {
  const fields = {
    workspaceContextVersion: WORKSPACE_CONTEXT_VERSION,
    activeWorkspaceId: String(context.workspace._id),
  };
  if (context.workspace.type === "ORGANIZATION") {
    fields.activeOrganizationId = String(context.organization._id);
  }
  return fields;
}

export function applyWorkspaceContextToSession(session, context) {
  if (!session || !context?.workspace || !["PERSONAL", "ORGANIZATION"].includes(context.workspace.type)) {
    throw new TypeError("A session and validated Workspace context are required.");
  }

  const fields = sessionFieldsFor(context);
  session.workspaceContextVersion = fields.workspaceContextVersion;
  session.activeWorkspaceId = fields.activeWorkspaceId;
  if (context.workspace.type === "PERSONAL") delete session.activeOrganizationId;
  else session.activeOrganizationId = fields.activeOrganizationId;
  return fields;
}

export function saveWorkspaceContext(session, context) {
  return new Promise((resolve, reject) => {
    if (!session || typeof session.save !== "function") {
      reject(new TypeError("A persistable session is required."));
      return;
    }
    const previous = Object.fromEntries(
      ["workspaceContextVersion", "activeWorkspaceId", "activeOrganizationId"]
        .filter((key) => Object.hasOwn(session, key))
        .map((key) => [key, session[key]]),
    );
    const restore = () => {
      for (const key of ["workspaceContextVersion", "activeWorkspaceId", "activeOrganizationId"]) delete session[key];
      Object.assign(session, previous);
    };
    let fields;
    try {
      fields = applyWorkspaceContextToSession(session, context);
    } catch (error) {
      restore();
      reject(error);
      return;
    }
    try {
      session.save((error) => {
        if (error) {
          restore();
          reject(new AppError(503, "Workspace context could not be saved. Please retry.", "WORKSPACE_SESSION_SAVE_FAILED"));
        } else resolve(fields);
      });
    } catch {
      restore();
      reject(new AppError(503, "Workspace context could not be saved. Please retry.", "WORKSPACE_SESSION_SAVE_FAILED"));
    }
  });
}

export function createWorkspaceContextService({
  workspaceModel,
  organizationModel,
  membershipModel,
  workspaceProvisioningService,
  workspaceAccessService,
  provisioningReadiness,
}) {
  if (!workspaceModel || !organizationModel || !membershipModel
    || !workspaceProvisioningService || !workspaceAccessService || !provisioningReadiness) {
    throw new TypeError("workspaceModel, organizationModel, membershipModel, workspaceProvisioningService, workspaceAccessService, and provisioningReadiness are required.");
  }

  async function validateOrganizationAccess(userId, organizationId) {
    const [organization, membership] = await Promise.all([
      organizationModel.findOne({ _id: organizationId }),
      membershipModel.findOne({ user: userId, organization: organizationId, status: "ACTIVE" }),
    ]);
    requireActiveOrganizationAndMembership({ organization, membership, userId, organizationId });
    return { organization, membership };
  }

  async function resolveAuthorized(workspace, userId) {
    const access = await workspaceAccessService.resolveWorkspaceAccess({ userId, workspaceId: workspace._id });
    return { ...access, sessionFields: sessionFieldsFor(access) };
  }

  async function findOrganizationWorkspaceMapping(organizationId) {
    const [byId, byOrganization] = await Promise.all([
      workspaceModel.findOne({ _id: organizationId }),
      workspaceModel.findOne({ organizationId }),
    ]);
    if (byId && byOrganization && String(byId._id) !== String(byOrganization._id)) {
      throw new AppError(404, "Workspace not found or access is unavailable.", "WORKSPACE_ACCESS_DENIED");
    }
    const workspace = byId ?? byOrganization;
    if (workspace && (workspace.type !== "ORGANIZATION"
      || String(workspace._id) !== String(workspace.organizationId)
      || String(workspace._id) !== String(organizationId))) {
      throw new AppError(404, "Workspace not found or access is unavailable.", "WORKSPACE_ACCESS_DENIED");
    }
    return workspace;
  }

  return {
    isProvisioningAvailable() {
      return typeof provisioningReadiness.isReady === "function" ? provisioningReadiness.isReady() : true;
    },

    async resolveExistingPersonalWorkspace(authenticatedUserId) {
      const userId = requireAuthenticatedUser(authenticatedUserId);
      const workspace = await workspaceModel.findOne({ type: "PERSONAL", ownerUserId: userId });
      if (!workspace) throw new AppError(404, "Personal Workspace is not provisioned.", "PERSONAL_WORKSPACE_NOT_FOUND");
      return resolveAuthorized(workspace, userId);
    },

    async ensurePersonalWorkspace(authenticatedUserId) {
      const userId = requireAuthenticatedUser(authenticatedUserId);
      const existing = await workspaceModel.findOne({ type: "PERSONAL", ownerUserId: userId });
      if (existing?.status === "ACTIVE") return resolveAuthorized(existing, userId);
      if (existing?.status === "INACTIVE") {
        throw new AppError(409, "Personal Workspace is inactive and requires support.", "PERSONAL_WORKSPACE_INACTIVE");
      }
      if (existing && existing.status !== "PROVISIONING") {
        throw new AppError(409, "Personal Workspace state is inconsistent.", "WORKSPACE_CONFLICT");
      }
      provisioningReadiness.assertReady();
      const workspace = await workspaceProvisioningService.ensurePersonalWorkspace(userId);
      return resolveAuthorized(workspace, userId);
    },

    async resolveExistingOrganizationWorkspace(authenticatedUserId, organizationIdValue) {
      const userId = requireAuthenticatedUser(authenticatedUserId);
      const organizationId = objectId(organizationIdValue, "Organization ID");
      const verified = await validateOrganizationAccess(userId, organizationId);
      const workspace = await findOrganizationWorkspaceMapping(organizationId);
      if (!workspace) throw new AppError(404, "Organization Workspace is not provisioned.", "WORKSPACE_NOT_PROVISIONED");
      requireOrganizationWorkspaceMapping(workspace, verified.organization, organizationId);
      return resolveAuthorized(workspace, userId);
    },

    async ensureOrganizationWorkspace(authenticatedUserId, organizationIdValue) {
      const userId = requireAuthenticatedUser(authenticatedUserId);
      const organizationId = objectId(organizationIdValue, "Organization ID");
      const verified = await validateOrganizationAccess(userId, organizationId);
      const existing = await findOrganizationWorkspaceMapping(organizationId);
      if (existing) {
        requireOrganizationWorkspaceMapping(existing, verified.organization, organizationId);
        if (existing.status === "ACTIVE") return resolveAuthorized(existing, userId);
        if (existing.status === "INACTIVE") {
          throw new AppError(409, "Organization Workspace is inactive.", "WORKSPACE_INACTIVE");
        }
      }
      provisioningReadiness.assertReady();
      const workspace = await workspaceProvisioningService.ensureOrganizationWorkspace(organizationId);
      requireOrganizationWorkspaceMapping(workspace, verified.organization, organizationId);
      return resolveAuthorized(workspace, userId);
    },

    async resolveExistingWorkspace(authenticatedUserId, workspaceIdValue) {
      const userId = requireAuthenticatedUser(authenticatedUserId);
      const workspaceId = objectId(workspaceIdValue, "Workspace ID");
      const workspace = await workspaceModel.findOne({ _id: workspaceId });
      if (!workspace) throw new AppError(404, "Workspace not found.", "WORKSPACE_NOT_FOUND");
      if (workspace.type === "PERSONAL") {
        if (String(workspace.ownerUserId) !== String(userId)) {
          throw new AppError(404, "Workspace not found or access is unavailable.", "WORKSPACE_ACCESS_DENIED");
        }
      } else if (workspace.type === "ORGANIZATION") {
        const verified = await validateOrganizationAccess(userId, workspace.organizationId);
        requireOrganizationWorkspaceMapping(workspace, verified.organization);
      } else {
        throw new AppError(404, "Workspace not found or access is unavailable.", "WORKSPACE_ACCESS_DENIED");
      }
      return resolveAuthorized(workspace, userId);
    },
  };
}
