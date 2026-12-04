import { AppError } from "../utils/app-error.js";
import {
  getWorkspaceSessionState,
  saveWorkspaceContext,
} from "../modules/workspaces/services/workspace-context.service.js";

function saveSession(session) {
  return new Promise((resolve, reject) => session.save((error) => error ? reject(error) : resolve()));
}

async function resolveLegacyContext({ userId, session, membershipModel, organizationModel }) {
  let membership;
  let organizationId = session.activeOrganizationId;
  let needsLegacySave = false;

  if (organizationId) {
    membership = await membershipModel.findOne({ user: userId, organization: organizationId, status: "ACTIVE" });
    if (!membership) throw new AppError(403, "You do not have active access to this organization.", "ORGANIZATION_ACCESS_DENIED");
  } else {
    const memberships = await membershipModel.find({ user: userId, status: "ACTIVE" }).limit(2);
    if (!memberships.length) throw new AppError(403, "You do not belong to an active organization.", "ORGANIZATION_MEMBERSHIP_REQUIRED");
    if (memberships.length > 1) throw new AppError(409, "Select an active organization before continuing.", "ACTIVE_ORGANIZATION_REQUIRED");
    [membership] = memberships;
    organizationId = String(membership.organization);
    needsLegacySave = true;
  }

  const organization = await organizationModel.findOne({ _id: organizationId, status: "ACTIVE" });
  if (!organization) throw new AppError(403, "This organization is unavailable.", "ORGANIZATION_ACCESS_DENIED");

  return { membership, organization, organizationId, needsLegacySave };
}

export function requireWorkspaceContext({ membershipModel, organizationModel, workspaceContextService } = {}) {
  return async function workspaceContext(req, _res, next) {
    try {
      const userId = String(req.authenticatedUser._id ?? req.authenticatedUser.id);
      const sessionState = getWorkspaceSessionState(req.session);

      if (sessionState.kind === "INVALID") {
        throw new AppError(409, "Workspace session context is invalid. Please select a Workspace again.", "WORKSPACE_CONTEXT_INVALID");
      }

      if (sessionState.kind === "WORKSPACE_AWARE_UNINITIALIZED") {
        throw new AppError(409, "Select an active Workspace before continuing.", "ACTIVE_WORKSPACE_REQUIRED");
      }

      if (sessionState.kind === "WORKSPACE_AWARE_ACTIVE") {
        if (!workspaceContextService) {
          throw new AppError(500, "Workspace context service is unavailable.", "WORKSPACE_CONTEXT_UNAVAILABLE");
        }
        const context = await workspaceContextService.resolveExistingWorkspace(userId, sessionState.activeWorkspaceId);
        const fields = context.sessionFields;
        if (context.workspace.type === "PERSONAL") {
          if (String(req.session.activeWorkspaceId) !== fields.activeWorkspaceId
            || req.session.activeOrganizationId !== undefined) {
            throw new AppError(409, "The active Workspace session context is inconsistent. Select a Workspace again.", "WORKSPACE_CONTEXT_STALE");
          }
          req.workspaceContext = context;
          req.workspaceId = String(context.workspace._id);
          req.workspaceType = "PERSONAL";
          req.workspaceRole = "PERSONAL_OWNER";
          req.organization = null;
          req.organizationMembership = null;
          return next();
        }

        if (context.workspace.type === "ORGANIZATION" && context.organization && context.membership) {
          if (String(req.session.activeWorkspaceId) !== fields.activeWorkspaceId
            || String(req.session.activeOrganizationId ?? "") !== fields.activeOrganizationId) {
            throw new AppError(409, "The active Workspace session context is inconsistent. Select a Workspace again.", "WORKSPACE_CONTEXT_STALE");
          }
          req.workspaceContext = context;
          req.workspaceId = String(context.workspace._id);
          req.workspaceType = "ORGANIZATION";
          req.workspaceRole = context.membership.role;
          req.organization = context.organization;
          req.organizationMembership = context.membership;
          return next();
        }

        throw new AppError(404, "Workspace not found or access is unavailable.", "WORKSPACE_ACCESS_DENIED");
      }

      const { membership, organization, organizationId, needsLegacySave } = await resolveLegacyContext({
        userId,
        session: req.session,
        membershipModel,
        organizationModel,
      });

      if (workspaceContextService) {
        try {
          const context = await workspaceContextService.ensureOrganizationWorkspace(userId, organizationId);
          await saveWorkspaceContext(req.session, context);
          req.workspaceContext = context;
          req.workspaceId = String(context.workspace._id);
          req.workspaceType = "ORGANIZATION";
          req.workspaceRole = context.membership.role;
          req.organization = context.organization;
          req.organizationMembership = context.membership;
          return next();
        } catch (upgradeError) {
          if (upgradeError?.code !== "WORKSPACE_PROVISIONING_DISABLED") {
            throw upgradeError;
          }
        }
      }

      if (needsLegacySave) {
        req.session.activeOrganizationId = organizationId;
        await saveSession(req.session);
      }

      req.workspaceId = organizationId;
      req.workspaceType = "ORGANIZATION";
      req.workspaceRole = membership.role;
      req.organization = organization;
      req.organizationMembership = membership;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
