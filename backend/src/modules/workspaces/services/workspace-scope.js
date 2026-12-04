export function resolveTenantFromRequest(req) {
  if (req.workspaceType === "PERSONAL") {
    return {
      workspaceType: "PERSONAL",
      workspaceId: String(req.workspaceId),
      organizationId: null,
    };
  }
  const organizationId = String(req.organization._id ?? req.organization.id);
  return {
    workspaceType: "ORGANIZATION",
    workspaceId: String(req.workspaceId ?? organizationId),
    organizationId,
  };
}

export function scopeFilter(tenantOrOrganizationId) {
  if (tenantOrOrganizationId && typeof tenantOrOrganizationId === "object" && "workspaceType" in tenantOrOrganizationId) {
    if (tenantOrOrganizationId.workspaceType === "PERSONAL") {
      return { workspace: tenantOrOrganizationId.workspaceId, organization: null };
    }
    return { organization: tenantOrOrganizationId.organizationId };
  }
  return { organization: tenantOrOrganizationId };
}

export function scopeCreateFields(tenantOrOrganizationId) {
  if (tenantOrOrganizationId && typeof tenantOrOrganizationId === "object" && "workspaceType" in tenantOrOrganizationId) {
    if (tenantOrOrganizationId.workspaceType === "PERSONAL") {
      return { workspace: tenantOrOrganizationId.workspaceId, organization: null };
    }
    return {
      workspace: tenantOrOrganizationId.workspaceId,
      organization: tenantOrOrganizationId.organizationId,
    };
  }
  return { organization: tenantOrOrganizationId };
}

export function isPersonalOwner(req) {
  return req.workspaceType === "PERSONAL" && req.workspaceRole === "PERSONAL_OWNER";
}
