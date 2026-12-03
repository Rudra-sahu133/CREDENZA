import type { Certificate, CertificateExpiryState, CertificateStatus } from "@/types/certificate";

export function CertificateStatusBadge({ status }: { status: CertificateStatus }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${status === "ACTIVE" ? "bg-emerald-50 text-emerald-800 ring-emerald-600/15" : "bg-slate-100 text-slate-600 ring-slate-500/15"}`}>{status === "ACTIVE" ? "Active" : "Archived"}</span>;
}

export function CertificateExpiryBadge({ state, daysUntilExpiry }: { state: CertificateExpiryState; daysUntilExpiry: number | null }) {
  if (state === "NO_EXPIRY") return <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">No expiry</span>;
  const styles = state === "EXPIRED" ? "bg-red-50 text-red-800" : state === "DUE_SOON" ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800";
  const detail = daysUntilExpiry === null ? "" : daysUntilExpiry < 0 ? `Expired ${Math.abs(daysUntilExpiry)} days ago` : daysUntilExpiry === 0 ? "Due today" : `${daysUntilExpiry} days left`;
  return <span className="inline-flex flex-col items-start gap-0.5"><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${styles}`}>{state === "DUE_SOON" ? "Due soon" : state[0] + state.slice(1).toLowerCase()}</span>{detail && <span className="text-[11px] text-slate-500">{detail}</span>}</span>;
}

export const certificateDate = (value: string | null) => value ? value.slice(0, 10) : "No expiry";

export function CertificateDetails({ certificate }: { certificate: Certificate }) {
  const fields = [["Professional", certificate.professional ? `${certificate.professional.firstName} ${certificate.professional.lastName}` : "Professional unavailable"], ["Certificate number", certificate.certificateNumber], ["Issuing organization", certificate.issuingOrganization], ["Issue date", certificateDate(certificate.issueDate)], ["Expiry date", certificateDate(certificate.expiryDate)], ["Created", new Date(certificate.createdAt).toLocaleString()], ["Last updated", new Date(certificate.updatedAt).toLocaleString()]] as const;
  return <div><div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-5"><div><p className="text-xs font-semibold uppercase tracking-wide text-blue-800">Certificate</p><h3 className="mt-1 text-xl font-semibold text-slate-950">{certificate.certificateName}</h3></div><div className="flex flex-col items-end gap-2"><CertificateStatusBadge status={certificate.status}/><CertificateExpiryBadge state={certificate.expiryState} daysUntilExpiry={certificate.daysUntilExpiry}/></div></div><dl className="grid gap-x-6 gap-y-5 py-5 sm:grid-cols-2">{fields.map(([label, value]) => <div key={label}><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm font-medium text-slate-900">{value || "Not provided"}</dd></div>)}</dl>{certificate.description && <section className="border-t border-slate-100 pt-5"><h4 className="text-sm font-semibold">Description</h4><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{certificate.description}</p></section>}</div>;
}
