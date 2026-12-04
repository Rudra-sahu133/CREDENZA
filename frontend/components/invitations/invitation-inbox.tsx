"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  acceptInboxInvitation,
  listInboxInvitations,
  rejectInboxInvitation,
  TeamApiError,
} from "@/services/team";
import type { InboxInvitation } from "@/types/team";

type Props = {
  onAccepted?: () => void;
};

function explainInboxError(cause: unknown, fallback: string): string {
  if (!(cause instanceof TeamApiError)) return cause instanceof Error ? cause.message : fallback;
  if (cause.code === "INVITATION_EXPIRED") return "This invitation has expired. Ask an Organization Admin to send a new invitation.";
  if (cause.code === "INVITATION_NOT_PENDING") return "This invitation has already been processed.";
  if (cause.code === "MEMBERSHIP_INACTIVE") return "Your previous membership in this organization is inactive. Ask an Organization Admin to reactivate it.";
  if (cause.code === "INVITATION_EMAIL_MISMATCH") return "This invitation is addressed to a different email address.";
  return cause.message || fallback;
}

export function InvitationInbox({ onAccepted }: Props) {
  const router = useRouter();
  const [invitations, setInvitations] = useState<InboxInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadInbox = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await listInboxInvitations();
      setInvitations(result.invitations);
    } catch (cause) {
      if (cause instanceof TeamApiError && cause.status === 401) {
        router.replace("/login");
        return;
      }
      setError(explainInboxError(cause, "Unable to load your invitation inbox."));
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void Promise.resolve().then(loadInbox);
  }, [loadInbox]);

  async function handleAccept(item: InboxInvitation) {
    setActingId(item.id);
    setError(null);
    setNotice(null);
    try {
      const result = await acceptInboxInvitation(item.id);
      setInvitations((current) => current.filter((entry) => entry.id !== item.id));
      setNotice(
        result.alreadyMember
          ? `Invitation confirmed for ${result.organization.name}. You can switch to it from the workspace switcher.`
          : `Joined ${result.organization.name}. You can now switch to it from the workspace switcher.`,
      );
      onAccepted?.();
    } catch (cause) {
      if (cause instanceof TeamApiError && cause.status === 401) {
        router.replace("/login");
        return;
      }
      if (cause instanceof TeamApiError && ["INVITATION_EXPIRED", "INVITATION_NOT_PENDING"].includes(cause.code ?? "")) {
        setInvitations((current) => current.filter((entry) => entry.id !== item.id));
      }
      setError(explainInboxError(cause, "Unable to accept this invitation."));
    } finally {
      setActingId(null);
    }
  }

  async function handleReject(item: InboxInvitation) {
    setActingId(item.id);
    setError(null);
    setNotice(null);
    try {
      await rejectInboxInvitation(item.id);
      setInvitations((current) => current.filter((entry) => entry.id !== item.id));
      setNotice(`Rejected invitation from ${item.organization.name}. A new invitation will be required if you need access later.`);
    } catch (cause) {
      if (cause instanceof TeamApiError && cause.status === 401) {
        router.replace("/login");
        return;
      }
      if (cause instanceof TeamApiError && ["INVITATION_EXPIRED", "INVITATION_NOT_PENDING"].includes(cause.code ?? "")) {
        setInvitations((current) => current.filter((entry) => entry.id !== item.id));
      }
      setError(explainInboxError(cause, "Unable to reject this invitation."));
    } finally {
      setActingId(null);
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-white bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Invitation inbox</h2>
          <p className="mt-1 text-sm text-slate-500">Pending organization invitations addressed to your verified email.</p>
        </div>
        <button
          type="button"
          disabled={loading || actingId !== null}
          onClick={() => void loadInbox()}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Refresh
        </button>
      </div>

      {notice && <p role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{notice}</p>}
      {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}

      {loading && <p role="status" className="mt-4 text-sm text-slate-500">Loading pending invitations…</p>}

      {!loading && invitations.length === 0 && (
        <p className="mt-4 rounded-xl bg-slate-50 px-4 py-4 text-sm text-slate-600">No pending organization invitations.</p>
      )}

      {!loading && invitations.length > 0 && (
        <ul className="mt-4 space-y-3">
          {invitations.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 p-4">
              <div>
                <p className="font-semibold text-slate-900">{item.organization.name}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Role: {item.role} · Expires {item.expiresAt.slice(0, 10)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={actingId !== null}
                  onClick={() => void handleAccept(item)}
                  className="rounded-xl bg-[#173b70] px-4 py-2 text-xs font-semibold text-white hover:bg-[#10264a] disabled:opacity-50"
                >
                  {actingId === item.id ? "Working…" : "Accept"}
                </button>
                <button
                  type="button"
                  disabled={actingId !== null}
                  onClick={() => void handleReject(item)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Reject
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
