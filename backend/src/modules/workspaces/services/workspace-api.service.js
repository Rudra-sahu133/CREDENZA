import mongoose from "mongoose";
import { AppError } from "../../../utils/app-error.js";
import {
  getWorkspaceSessionState,
  saveWorkspaceContext,
  WORKSPACE_CONTEXT_VERSION,
} from "./workspace-context.service.js";

function idText(value) {
  return value == null ? "" : String(value);
}

function ensureSessionMatchesContext(session, context) {
  const fields = context.sessionFields;
  if (String(session.activeWorkspaceId) !== fields.activeWorkspaceId
    || (fields.activeOrganizationId
      ? String(session.activeOrganizationId) !== fields.activeOrganizationId
      : session.activeOrganizationId !== undefined)) {
    throw new AppError(409, "The active Workspace session context is inconsistent. Select a Workspace again.", "WORKSPACE_CONTEXT_STALE");
  }
}

function requireSessionContextService(userId, session) {
  if (!session) throw new AppError(401, "Authentication is required.", "AUTHENTICATION_REQUIRED");
  return { userId: String(userId), state: getWorkspaceSessionState(session) };
}

export function createWorkspaceApiService({
  workspaceModel,
  organizationModel,
  membershipModel,
  workspaceContextService,
}) {
  if (!workspaceModel || !organizationModel || !membershipModel || !workspaceContextService) {
    throw new TypeError("workspaceModel, organizationModel, membershipModel, and workspaceContextService are required.");
  }

  async function listAccessibleWorkspaces(authenticatedUserId, session) {
    const userId = new mongoose.Types.ObjectId(String(authenticatedUserId));
    const state = getWorkspaceSessionState(session);
    if (state.kind === "INVALID") {
      throw new AppError(409, "Workspace session context is invalid. Please select a Workspace again.", "WORKSPACE_CONTEXT_INVALID");
    }

    let activeWorkspaceId = null;
    const provisioningAvailable = workspaceContextService.isProvisioningAvailable?.() ?? true;
    if (state.kind === "WORKSPACE_AWARE_ACTIVE") {
      const context = await workspaceContextService.resolveExistingWorkspace(userId, state.activeWorkspaceId);
      ensureSessionMatchesContext(session, context);
      activeWorkspaceId = context.sessionFields.activeWorkspaceId;
    }

    const [personalWorkspace, memberships] = await Promise.all([
      workspaceModel.findOne({ type: "PERSONAL", ownerUserId: userId }),
      membershipModel.find({ user: userId, status: "ACTIVE" }),
    ]);
    const membershipByOrganization = new Map();
    for (const membership of memberships ?? []) {
      if (["ORG_ADMIN", "OPERATIONS", "STAFF"].includes(membership.role)) {
        membershipByOrganization.set(idText(membership.organization), membership);
      }
    }

    const organizationIds = [...membershipByOrganization.keys()].map((id) => new mongoose.Types.ObjectId(id));
    const organizations = organizationIds.length
      ? await organizationModel.find({ _id: { $in: organizationIds }, status: "ACTIVE" })
      : [];
    const activeOrganizations = new Map((organizations ?? []).map((organization) => [idText(organization._id), organization]));
    const idsWithActiveOrganizations = [...activeOrganizations.keys()].map((id) => new mongoose.Types.ObjectId(id));
    const relatedWorkspaces = idsWithActiveOrganizations.length
      ? await workspaceModel.find({
        $or: [
          { _id: { $in: idsWithActiveOrganizations } },
          { organizationId: { $in: idsWithActiveOrganizations } },
        ],
      })
      : [];

    const workspaces = [];
    if (!personalWorkspace) {
      workspaces.push({
        workspaceId: null,
        targetWorkspaceId: null,
        type: "PERSONAL",
        displayName: "Personal Workspace",
        status: "NOT_PROVISIONED",
        workspaceExists: false,
        availability: provisioningAvailable ? "PROVISIONABLE" : "PROVISIONING_DISABLED",
        isCurrent: false,
        contextRole: null,
        organization: null,
      });
    } else {
      const personalActive = personalWorkspace.status === "ACTIVE";
      if (personalActive) await workspaceContextService.resolveExistingPersonalWorkspace(userId);
      const validStatus = ["ACTIVE", "PROVISIONING", "INACTIVE"].includes(personalWorkspace.status);
      workspaces.push({
        workspaceId: idText(personalWorkspace._id),
        targetWorkspaceId: idText(personalWorkspace._id),
        type: "PERSONAL",
        displayName: "Personal Workspace",
        status: validStatus ? personalWorkspace.status : "CONFLICT",
        workspaceExists: true,
        availability: personalActive ? "AVAILABLE"
          : personalWorkspace.status === "PROVISIONING" ? (provisioningAvailable ? "PROVISIONING" : "PROVISIONING_DISABLED")
            : personalWorkspace.status === "INACTIVE" ? "INACTIVE" : "CONFLICT",
        isCurrent: activeWorkspaceId === idText(personalWorkspace._id),
        contextRole: personalActive ? "PERSONAL_OWNER" : null,
        organization: null,
      });
    }

    for (const [organizationId, organization] of activeOrganizations) {
      const membership = membershipByOrganization.get(organizationId);
      const related = (relatedWorkspaces ?? []).filter((workspace) =>
        idText(workspace._id) === organizationId || idText(workspace.organizationId) === organizationId);
      const exact = related.length === 1
        && related[0].type === "ORGANIZATION"
        && idText(related[0]._id) === organizationId
        && idText(related[0].organizationId) === organizationId
        && (related[0].ownerUserId === null || related[0].ownerUserId === undefined);
      const workspace = exact ? related[0] : null;
      const stateValue = related.length === 0 ? "NOT_PROVISIONED" : !exact ? "CONFLICT" : workspace.status;
      const knownStatus = ["ACTIVE", "PROVISIONING", "INACTIVE", "NOT_PROVISIONED", "CONFLICT"].includes(stateValue)
        ? stateValue
        : "CONFLICT";
      workspaces.push({
        workspaceId: workspace ? idText(workspace._id) : null,
        targetWorkspaceId: organizationId,
        type: "ORGANIZATION",
        displayName: organization.name,
        status: knownStatus,
        workspaceExists: Boolean(workspace),
        availability: knownStatus === "ACTIVE" ? "AVAILABLE"
          : knownStatus === "PROVISIONING" ? "PROVISIONING"
            : knownStatus === "NOT_PROVISIONED" ? (provisioningAvailable ? "PROVISIONABLE" : "PROVISIONING_DISABLED")
              : knownStatus === "INACTIVE" ? "INACTIVE" : "CONFLICT",
        isCurrent: (activeWorkspaceId && activeWorkspaceId === organizationId)
          || (state.kind === "LEGACY" && state.activeOrganizationId === organizationId),
        contextRole: membership.role,
        organization: { id: organizationId, name: organization.name, status: "ACTIVE" },
      });
    }

    if (state.kind === "LEGACY" && state.activeOrganizationId
      && !activeOrganizations.has(String(state.activeOrganizationId))) {
      throw new AppError(409, "The legacy active Organization is no longer available. Select a Workspace again.", "WORKSPACE_CONTEXT_STALE");
    }

    return { workspaces, activeWorkspaceId };
  }

  async function getCurrentWorkspace(authenticatedUserId, session) {
    const { userId, state } = requireSessionContextService(authenticatedUserId, session);
    if (state.kind === "INVALID") {
      throw new AppError(409, "Workspace session context is invalid. Please select a Workspace again.", "WORKSPACE_CONTEXT_INVALID");
    }

    let context;
    if (state.kind === "WORKSPACE_AWARE_ACTIVE") {
      context = await workspaceContextService.resolveExistingWorkspace(userId, state.activeWorkspaceId);
      ensureSessionMatchesContext(session, context);
      return context;
    }

    if (state.kind === "WORKSPACE_AWARE_UNINITIALIZED") {
      context = await workspaceContextService.ensurePersonalWorkspace(userId);
      await saveWorkspaceContext(session, context);
      return context;
    }

    if (state.activeOrganizationId) {
      context = await workspaceContextService.ensureOrganizationWorkspace(userId, state.activeOrganizationId);
      await saveWorkspaceContext(session, context);
      return context;
    }

    const listed = await listAccessibleWorkspaces(userId, session);
    const organizations = listed.workspaces.filter((workspace) => workspace.type === "ORGANIZATION");
    if (organizations.length > 1) {
      throw new AppError(409, "Select an Organization Workspace to continue.", "ACTIVE_WORKSPACE_REQUIRED");
    }
    if (organizations.length === 1) {
      context = await workspaceContextService.ensureOrganizationWorkspace(userId, organizations[0].targetWorkspaceId);
    } else {
      context = await workspaceContextService.ensurePersonalWorkspace(userId);
    }
    await saveWorkspaceContext(session, context);
    return context;
  }

  async function ensurePersonalWorkspace(authenticatedUserId, session) {
    const { userId } = requireSessionContextService(authenticatedUserId, session);
    const context = await workspaceContextService.ensurePersonalWorkspace(userId);
    await saveWorkspaceContext(session, context);
    return context;
  }

  async function switchWorkspace(authenticatedUserId, workspaceIdValue, session) {
    const { userId } = requireSessionContextService(authenticatedUserId, session);
    const workspaceId = String(workspaceIdValue ?? "");
    let context;
    try {
      context = await workspaceContextService.resolveExistingWorkspace(userId, workspaceId);
    } catch (error) {
      if (error?.code !== "WORKSPACE_NOT_FOUND") throw error;
      // Organization Workspace IDs deterministically equal Organization IDs. The
      // context service independently verifies membership and organization status
      // before it provisions a missing Workspace.
      context = await workspaceContextService.ensureOrganizationWorkspace(userId, workspaceId);
    }
    await saveWorkspaceContext(session, context);
    return context;
  }

  return { listAccessibleWorkspaces, getCurrentWorkspace, ensurePersonalWorkspace, switchWorkspace };
}
