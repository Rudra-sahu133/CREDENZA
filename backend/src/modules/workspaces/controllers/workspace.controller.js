function presentContext(context) {
  const workspace = context.workspace;
  return {
    workspace: {
      id: String(workspace._id),
      type: workspace.type,
      name: workspace.type === "PERSONAL" ? "Personal Workspace" : context.organization.name,
      status: workspace.status,
    },
    contextRole: context.workspaceRole,
    organization: context.organization
      ? { id: String(context.organization._id), name: context.organization.name, status: context.organization.status }
      : null,
    membership: context.membership
      ? { role: context.membership.role, status: context.membership.status }
      : null,
  };
}

export function createWorkspaceController(workspaceApiService) {
  return {
    async list(req, res, next) {
      try {
        const result = await workspaceApiService.listAccessibleWorkspaces(req.authenticatedUser._id, req.session);
        return res.status(200).json(result);
      } catch (error) {
        return next(error);
      }
    },

    async current(req, res, next) {
      try {
        const context = await workspaceApiService.getCurrentWorkspace(req.authenticatedUser._id, req.session);
        return res.status(200).json(presentContext(context));
      } catch (error) {
        return next(error);
      }
    },

    async ensurePersonal(req, res, next) {
      try {
        const context = await workspaceApiService.ensurePersonalWorkspace(req.authenticatedUser._id, req.session);
        return res.status(200).json(presentContext(context));
      } catch (error) {
        return next(error);
      }
    },

    async selectActive(req, res, next) {
      try {
        const context = await workspaceApiService.switchWorkspace(
          req.authenticatedUser._id,
          req.validatedWorkspace.workspaceId,
          req.session,
        );
        return res.status(200).json(presentContext(context));
      } catch (error) {
        return next(error);
      }
    },
  };
}
