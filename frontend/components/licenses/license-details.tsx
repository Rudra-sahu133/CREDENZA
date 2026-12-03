import type { License } from "@/types/license";
import { displayUtcDate, ExpiryBadge, LicenseStatusBadge } from "@/components/licenses/license-badges";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="min-w-0"><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm font-medium text-slate-900">{children || "Not provided"}</dd></div>;
}

export function LicenseDetails({ license }: { license: License }) {
  return <div>
    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5"><div><p className="text-xs font-semibold uppercase tracking-wide text-blue-800">{license.licenseType}</p><h3 className="mt-1 text-xl font-semibold text-slate-950">{license.licenseNumber}</h3><p className="mt-1 text-sm text-slate-500">{license.professional ? `${license.professional.firstName} ${license.professional.lastName}` : "Professional unavailable"}</p></div><div className="flex flex-col items-end gap-2"><LicenseStatusBadge status={license.status} /><ExpiryBadge state={license.expiryState} daysUntilExpiry={license.daysUntilExpiry} /></div></div>
    <dl className="grid gap-x-6 gap-y-5 py-5 sm:grid-cols-2"><Field label="Issuing authority">{license.issuingAuthority}</Field><Field label="Jurisdiction">{license.jurisdiction}</Field><Field label="Issue date">{displayUtcDate(license.issueDate)}</Field><Field label="Expiry date">{displayUtcDate(license.expiryDate)}</Field><Field label="Created">{new Date(license.createdAt).toLocaleString()}</Field><Field label="Last updated">{new Date(license.updatedAt).toLocaleString()}</Field></dl>
    <section className="border-t border-slate-100 pt-5"><h4 className="text-sm font-semibold text-slate-900">Renewal history</h4>{license.renewals.length === 0 ? <p className="mt-3 text-sm text-slate-500">No renewals recorded.</p> : <ol className="mt-3 space-y-3">{[...license.renewals].reverse().map((renewal, index) => <li key={`${renewal.renewedAt}-${index}`} className="rounded-xl border border-slate-200 p-4"><p className="text-sm font-medium text-slate-900">{displayUtcDate(renewal.previousExpiryDate)} <span className="px-1 text-slate-400">→</span> {displayUtcDate(renewal.newExpiryDate)}</p><p className="mt-1 text-xs text-slate-500">Renewed {new Date(renewal.renewedAt).toLocaleDateString()} · User {renewal.renewedBy}</p>{renewal.notes && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{renewal.notes}</p>}</li>)}</ol>}</section>
  </div>;
}
