import { getApiBaseUrl } from "@/services/auth";
import type { InboxInvitation, InvitationStatus, OrganizationInvitation, OrganizationRole, TeamMember, MembershipStatus } from "@/types/team";

export class TeamApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly code?: string) {
    super(message);
    this.name = "TeamApiError";
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    credentials: "include",
    cache: "no-store",
    headers: { Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new TeamApiError(payload.error || "Team request failed.", response.status, payload.code);
  return payload as T;
}

export const listMembers = () => request<{ memberships: TeamMember[] }>("/api/memberships");
export const listInvitations = () => request<{ invitations: OrganizationInvitation[] }>("/api/invitations");
export const createInvitation = (input: { email: string; role: OrganizationRole }) => request<{ invitation: OrganizationInvitation; delivery: string }>("/api/invitations", { method: "POST", body: JSON.stringify(input) });
export const resendInvitation = (id: string) => request<{ invitation: OrganizationInvitation; delivery: string }>(`/api/invitations/${encodeURIComponent(id)}/resend`, { method: "POST" });
export const revokeInvitation = (id: string) => request<{ invitation: { id: string; status: InvitationStatus } }>(`/api/invitations/${encodeURIComponent(id)}/revoke`, { method: "POST" });
export const updateMemberRole = (id: string, role: OrganizationRole) => request(`/api/memberships/${encodeURIComponent(id)}/role`, { method: "PATCH", body: JSON.stringify({ role }) });
export const updateMemberStatus = (id: string, status: Exclude<MembershipStatus, "PROVISIONING">) => request(`/api/memberships/${encodeURIComponent(id)}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
export const acceptInvitation = (token: string) => request("/api/invitations/accept", { method: "POST", body: JSON.stringify({ token }) });
export const listInboxInvitations = () => request<{ invitations: InboxInvitation[] }>("/api/invitations/inbox");
export const acceptInboxInvitation = (invitationId: string) => request<{ organization: { id: string; name: string }; membership: { id: string; role: OrganizationRole; status: MembershipStatus }; alreadyMember: boolean }>(`/api/invitations/inbox/${encodeURIComponent(invitationId)}/accept`, { method: "POST" });
export const rejectInboxInvitation = (invitationId: string) => request<{ invitation: { id: string; status: InvitationStatus; rejectedAt: string } }>(`/api/invitations/inbox/${encodeURIComponent(invitationId)}/reject`, { method: "POST" });
