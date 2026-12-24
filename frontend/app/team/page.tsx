"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useAuth } from "@/hooks/use-auth";
import { AppShell } from "@/components/layout/app-shell";
import { fetchCurrentWorkspace, isStaleWorkspaceError, WorkspaceApiError } from "@/services/workspaces";
import { createInvitation, listInvitations, listMembers, resendInvitation, revokeInvitation, updateMemberRole, updateMemberStatus } from "@/services/team";
import type { OrganizationInvitation, OrganizationRole, TeamMember } from "@/types/team";
import type { WorkspaceType } from "@/types/workspace";

const roles: OrganizationRole[] = ["ORG_ADMIN", "OPERATIONS", "STAFF"];

export default function TeamPage() {
  const auth = useAuth();
  const router = useRouter();
  const [workspaceType, setWorkspaceType] = useState<WorkspaceType | null>(null);
  const [organizationName, setOrganizationName] = useState("");
  const [currentRole, setCurrentRole] = useState<OrganizationRole | null>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [invitations, setInvitations] = useState<OrganizationInvitation[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<OrganizationRole>("STAFF");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const current = await fetchCurrentWorkspace();
      setWorkspaceType(current.workspace.type);
      if (current.workspace.type !== "ORGANIZATION" || !current.organization || !current.membership) {
        setOrganizationName("");
        setCurrentRole(null);
        setMembers([]);
        setInvitations([]);
        setHasLoaded(true);
        return;
      }
      setOrganizationName(current.organization.name);
      setCurrentRole(current.membership.role);
      const membersResult = await listMembers();
      setMembers(membersResult.memberships);
      if (current.membership.role === "ORG_ADMIN") {
        const invitationsResult = await listInvitations();
        setInvitations(invitationsResult.invitations);
      } else setInvitations([]);
    } catch (cause) {
      if (cause instanceof WorkspaceApiError && cause.status === 401) {
        router.replace("/login");
        return;
      }
      if (isStaleWorkspaceError(cause)) {
        router.replace("/organizations/select");
        return;
      }
      setError(cause instanceof Error ? cause.message : "Unable to load organization team.");
    } finally {
      setHasLoaded(true);
    }
  }, [router]);

  useEffect(() => {
    if (auth.status !== "authenticated") return;
    let active = true;
    void Promise.resolve().then(() => active ? load() : undefined);
    return () => { active = false; };
  }, [auth.status, load]);

  const activeAdmins = useMemo(() => members.filter((member) => member.status === "ACTIVE" && member.role === "ORG_ADMIN").length, [members]);

  async function handleInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);
    try {
      const result = await createInvitation({ email: email.trim(), role: inviteRole });
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("credenza:analytics", {
          detail: {
            name: "team_invitation_sent",
            params: { invited_role: inviteRole },
          },
        }));
      }
      setEmail("");
      setMessage(result.delivery === "development-outbox" ? "Invitation created. Inspect the development outbox at backend/.local-mail/." : "Invitation email sent.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create invitation.");
    } finally { setSubmitting(false); }
  }

  async function runAction(action: () => Promise<unknown>, successMessage: string) {
    setError(null);
    setMessage(null);
    try { await action(); setMessage(successMessage); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The action could not be completed."); }
  }

  if (auth.status === "loading" || (auth.status === "authenticated" && !hasLoaded)) return <main className="grid min-h-screen place-items-center bg-[#f4f7fb] text-slate-600" role="status">Loading your team...</main>;
  if (auth.status !== "authenticated") return <main className="grid min-h-screen place-items-center bg-[#f4f7fb] p-6"><Link className="rounded-xl bg-[#173b70] px-5 py-3 text-white" href="/login">Sign in to manage your team</Link></main>;

  return (
    <AppShell
      organizationName={organizationName || (workspaceType === "PERSONAL" ? "Personal Workspace" : "Your organization")}
      workspaceType={workspaceType}
      userName={auth.user?.name ?? "Account"}
      role={currentRole ?? (workspaceType === "PERSONAL" ? "PERSONAL_OWNER" : "Member")}
      onSignOut={async () => { await auth.signOut(); router.replace("/login"); }}
    >
    <main className="mx-auto max-w-6xl text-slate-900">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div><h1 className="text-3xl font-semibold">Team management</h1><p className="mt-1 text-sm text-slate-500">{organizationName || "Organization-only administration"}</p></div>
        </header>

        {error && <p role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
        {message && <p role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}
        {workspaceType === "PERSONAL" ? (
          <section className="rounded-2xl border border-white bg-white p-7 shadow-sm">
            <h2 className="text-xl font-semibold">Organization Workspace required</h2>
            <p className="mt-2 text-sm text-slate-600">Team and invitation administration are only available in an Organization Workspace. Switch to an Organization Workspace or create one to manage team members.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href="/organizations/select" className="inline-flex rounded-xl bg-[#173b70] px-4 py-3 text-sm font-semibold text-white">Choose workspace</Link>
              <Link href="/dashboard" className="inline-flex rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700">Back to overview</Link>
            </div>
          </section>
        ) : !organizationName ? (
          <section className="rounded-2xl border border-white bg-white p-7 shadow-sm"><h2 className="text-xl font-semibold">No active organization</h2><p className="mt-2 text-sm text-slate-600">Create an organization before managing a team.</p><Link href="/onboarding" className="mt-5 inline-flex rounded-xl bg-[#173b70] px-4 py-3 text-sm font-semibold text-white">Organization onboarding</Link></section>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <section className="rounded-2xl border border-white bg-white p-6 shadow-sm">
              <h2 className="text-xl font-semibold">Members <span className="text-sm font-normal text-slate-500">({members.length})</span></h2>
              {members.length === 0 ? <p className="mt-6 text-sm text-slate-500">No members yet.</p> : <ul className="mt-5 divide-y divide-slate-100">{members.map((member) => {
                const lastAdmin = member.role === "ORG_ADMIN" && member.status === "ACTIVE" && activeAdmins <= 1;
                return <li key={member.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                  <div className="min-w-[12rem]"><p className="font-medium">{member.user?.name ?? "Unknown user"}</p><p className="text-sm text-slate-500">{member.user?.email ?? "User unavailable"}</p><p className="mt-1 text-xs text-slate-400">{member.status}</p></div>
                  {currentRole === "ORG_ADMIN" ? <div className="flex flex-wrap gap-2"><select disabled={lastAdmin} title={lastAdmin ? "The organization must retain an active admin." : undefined} aria-label={`Role for ${member.user?.email ?? member.id}`} value={member.role} onChange={(event) => void runAction(() => updateMemberRole(member.id, event.target.value as OrganizationRole), "Member role updated.")} className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50">{roles.map((role) => <option key={role}>{role}</option>)}</select><button disabled={lastAdmin} title={lastAdmin ? "The organization must retain an active admin." : undefined} onClick={() => void runAction(() => updateMemberStatus(member.id, member.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"), "Member status updated.")} className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50">{member.status === "ACTIVE" ? "Deactivate" : "Activate"}</button></div> : <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">{member.role}</span>}
                </li>;
              })}</ul>}
              {currentRole !== "ORG_ADMIN" && <p className="mt-4 text-xs text-slate-500">Only Organization Admins can change member roles or status.</p>}
            </section>

            {currentRole === "ORG_ADMIN" && <section className="space-y-6">
              <div className="rounded-2xl border border-white bg-white p-6 shadow-sm">
                <h2 className="text-xl font-semibold">Invite a member</h2>
                <form onSubmit={handleInvite} className="mt-5 space-y-4">
                  <div><label htmlFor="invite-email" className="mb-2 block text-sm font-medium">Email address</label><input id="invite-email" type="email" required maxLength={320} value={email} onChange={(event) => setEmail(event.target.value)} className="min-h-11 w-full rounded-xl border border-slate-300 px-3" placeholder="person@example.com" /></div>
                  <div><label htmlFor="invite-role" className="mb-2 block text-sm font-medium">Role</label><select id="invite-role" value={inviteRole} onChange={(event) => setInviteRole(event.target.value as OrganizationRole)} className="min-h-11 w-full rounded-xl border border-slate-300 px-3">{roles.map((role) => <option key={role}>{role}</option>)}</select></div>
                  <button disabled={submitting} className="min-h-11 w-full rounded-xl bg-[#173b70] px-4 font-semibold text-white disabled:opacity-60">{submitting ? "Creating invitation..." : "Send invitation"}</button>
                </form>
                <p className="mt-3 text-xs leading-5 text-slate-500">Development invitations are written to the private backend/.local-mail outbox. Production email requires a configured transport.</p>
              </div>
              <div className="rounded-2xl border border-white bg-white p-6 shadow-sm">
                <h2 className="text-xl font-semibold">Invitations</h2>
                {invitations.filter((invitation) => invitation.status === "PENDING").length === 0 ? <p className="mt-4 text-sm text-slate-500">No pending invitations.</p> : <ul className="mt-4 space-y-3">{invitations.filter((invitation) => invitation.status === "PENDING").map((invitation) => <li key={invitation.id} className="rounded-xl border border-slate-100 p-4"><p className="font-medium">{invitation.email}</p><p className="mt-1 text-xs text-slate-500">{invitation.role} · Expires {new Date(invitation.expiresAt).toLocaleDateString()}</p><div className="mt-3 flex gap-2"><button onClick={() => void runAction(() => resendInvitation(invitation.id), "Invitation resent.")} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Resend</button><button onClick={() => void runAction(() => revokeInvitation(invitation.id), "Invitation revoked.")} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">Revoke</button></div></li>)}</ul>}
              </div>
            </section>}
          </div>
        )}
      </div>
    </main>
    </AppShell>
  );
}
