export type WorkspaceType = "PERSONAL" | "ORGANIZATION";

export type WorkspaceStatus =
  | "ACTIVE"
  | "PROVISIONING"
  | "INACTIVE"
  | "NOT_PROVISIONED"
  | "CONFLICT";

export type WorkspaceAvailability =
  | "AVAILABLE"
  | "PROVISIONABLE"
  | "PROVISIONING"
  | "PROVISIONING_DISABLED"
  | "INACTIVE"
  | "CONFLICT";

export type WorkspaceContextRole =
  | "PERSONAL_OWNER"
  | "ORG_ADMIN"
  | "OPERATIONS"
  | "STAFF";

export type WorkspaceOrganizationSummary = {
  id: string;
  name: string;
  status: "ACTIVE";
};

export type WorkspaceListItem = {
  workspaceId: string | null;
  targetWorkspaceId: string | null;
  type: WorkspaceType;
  displayName: string;
  status: WorkspaceStatus;
  workspaceExists: boolean;
  availability: WorkspaceAvailability;
  isCurrent: boolean;
  contextRole: WorkspaceContextRole | null;
  organization: WorkspaceOrganizationSummary | null;
};

export type WorkspaceListResponse = {
  workspaces: WorkspaceListItem[];
  activeWorkspaceId: string | null;
};

export type WorkspaceContext = {
  workspace: {
    id: string;
    type: WorkspaceType;
    name: string;
    status: "ACTIVE" | "PROVISIONING" | "INACTIVE";
  };
  contextRole: WorkspaceContextRole;
  organization: WorkspaceOrganizationSummary | null;
  membership: {
    role: "ORG_ADMIN" | "OPERATIONS" | "STAFF";
    status: "ACTIVE";
  } | null;
};
