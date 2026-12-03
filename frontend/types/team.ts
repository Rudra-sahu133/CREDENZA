export type OrganizationRole = "ORG_ADMIN" | "OPERATIONS" | "STAFF";
export type MembershipStatus = "ACTIVE" | "INACTIVE" | "PROVISIONING";
export type InvitationStatus = "PENDING" | "ACCEPTED" | "EXPIRED" | "REVOKED";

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
  createdAt: string;
};
