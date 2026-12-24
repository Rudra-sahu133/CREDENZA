export type PlatformOverview = {
  metrics: {
    totalUsers: number;
    usersWithPersonalWorkspace: number;
    totalActiveOrganizations: number;
    totalActiveMemberships: number;
    totalPendingInvitations: number;
    aggregates: {
      professionals: number;
      licenses: number;
      certificates: number;
    };
  };
  invitationStats: {
    pending: number;
    accepted: number;
    rejected: number;
    expired: number;
    revoked: number;
  };
};

export type PlatformSafeUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  createdAt: string | null;
};

export type PlatformOrganizationItem = {
  id: string;
  name: string;
  slug: string;
  industry: string | null;
  status: "ACTIVE" | "INACTIVE" | "PROVISIONING";
  createdAt: string | null;
  creator: PlatformSafeUser | null;
  activeMemberCount: number;
  totalMemberCount: number;
};

export type PlatformMemberEntry = {
  membershipId: string;
  role: "ORG_ADMIN" | "OPERATIONS" | "STAFF";
  status: "ACTIVE" | "INACTIVE" | "PROVISIONING";
  joinedAt: string | null;
  user: PlatformSafeUser | null;
};

export type PlatformOrganizationDetail = {
  organization: {
    id: string;
    name: string;
    slug: string;
    industry: string | null;
    status: "ACTIVE" | "INACTIVE" | "PROVISIONING";
    createdAt: string | null;
    creator: PlatformSafeUser | null;
    workspace: { id: string; status: string } | null;
  };
  memberCounts: {
    total: number;
    active: number;
    uniqueActiveUsers: number;
  };
  membersByRole: {
    ORG_ADMIN: PlatformMemberEntry[];
    OPERATIONS: PlatformMemberEntry[];
    STAFF: PlatformMemberEntry[];
  };
  aggregates: {
    professionals: number;
    licenses: number;
    certificates: number;
  };
};

export type PlatformUserItem = PlatformSafeUser & {
  hasPersonalWorkspace: boolean;
  personalWorkspaceStatus: string | null;
  activeMembershipCount: number;
  totalMembershipCount: number;
};

export type PlatformUserDetail = {
  user: PlatformSafeUser;
  personalWorkspace: { id: string; status: string; createdAt: string | null } | null;
  organizations: Array<{
    membershipId: string;
    role: "ORG_ADMIN" | "OPERATIONS" | "STAFF";
    status: "ACTIVE" | "INACTIVE" | "PROVISIONING";
    joinedAt: string | null;
    organization: { id: string; name: string; slug: string; status: string } | null;
  }>;
};

export type PlatformActivityEvent = {
  id: string;
  type: string;
  summary: string;
  status: string;
  occurredAt: string | null;
};

export type PlatformPagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type PlatformReports = {
  generatedAt: string;
  growth: {
    last7Days: { users: number; organizations: number; memberships: number; invitations: number };
    last30Days: { users: number; organizations: number; memberships: number; invitations: number };
  };
  workspaces: {
    personal: { total: number; active: number; inactive: number; provisioning: number };
    organization: { total: number; active: number; inactive: number; provisioning: number };
  };
  compliance: {
    professionals: { total: number; active: number; inactive: number };
    licenses: {
      total: number;
      active: number;
      pendingRenewal: number;
      inactive: number;
      expired: number;
      expiringWithin30Days: number;
    };
    certificates: {
      total: number;
      active: number;
      inactive: number;
      expired: number;
      expiringWithin30Days: number;
    };
  };
  training: {
    courses: { total: number; active: number; inactive: number };
    assignments: {
      total: number;
      notStarted: number;
      inProgress: number;
      completed: number;
      cancelled: number;
      completionRate: number;
    };
  };
  invitations: {
    total: number;
    pending: number;
    accepted: number;
    rejected: number;
    expired: number;
    revoked: number;
    acceptanceRate: number;
  };
};

export type PlatformDailyAcquisitionPoint = {
  date: string;
  users: number;
  organizations: number;
  total: number;
  previousDayUsers: number;
  usersDelta: number;
  previousDayOrganizations: number;
  organizationsDelta: number;
};

export type PlatformDailyAcquisition = {
  generatedAt: string;
  source: "DATABASE_TIMESTAMPS";
  days: 7 | 30;
  totals: {
    users: number;
    organizations: number;
    todayUsers: number;
    previousDayUsers: number;
    usersDayOverDayDelta: number;
    todayOrganizations: number;
    previousDayOrganizations: number;
    organizationsDayOverDayDelta: number;
  };
  series: PlatformDailyAcquisitionPoint[];
};

export type PlatformFeedbackItem = {
  id: string;
  rating: number;
  category: "GENERAL" | "BUG" | "FEATURE_REQUEST" | "UI_UX";
  comments: string | null;
  workspaceType: "PERSONAL" | "ORGANIZATION";
  workspaceLabel: string;
  createdAt: string | null;
};
