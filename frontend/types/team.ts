export type OrganizationRole = "ORG_ADMIN" | "OPERATIONS" | "STAFF";
export type MembershipStatus = "ACTIVE" | "INACTIVE" | "PROVISIONING";
export type InvitationStatus = "PENDING" | "ACCEPTED" | "REJECTED" | "EXPIRED" | "REVOKED";

export type TeamMember = {
  id: string;
  user: { id: string; name: string; email: string } | null;
  role: OrganizationRole;
  status: MembershipStatus;
  joinedAt: string;
};

export type OrganizationInvitation = {
  id: string;
  email: string;
  role: OrganizationRole;
  status: InvitationStatus;
  expiresAt: string;
  acceptedAt: string | null;
  rejectedAt?: string | null;
  createdAt: string;
};

export type InboxInvitation = {
  id: string;
  organization: { id: string; name: string; slug: string };
  email: string;
  role: OrganizationRole;
  status: InvitationStatus;
  expiresAt: string;
  createdAt: string;
};
