import type { LicenseExpiryState, LicenseStatus } from "@/types/license";

export function ExpiryBadge({ state, daysUntilExpiry }: { state: LicenseExpiryState; daysUntilExpiry: number }) {
  const styles = state === "EXPIRED" ? "bg-red-50 text-red-800 ring-red-600/15" : state === "DUE_SOON" ? "bg-amber-50 text-amber-800 ring-amber-600/20" : "bg-emerald-50 text-emerald-800 ring-emerald-600/15";
  const helper = daysUntilExpiry < 0 ? `Expired ${Math.abs(daysUntilExpiry)} ${Math.abs(daysUntilExpiry) === 1 ? "day" : "days"} ago` : daysUntilExpiry === 0 ? "Due today" : daysUntilExpiry <= 30 ? `Due in ${daysUntilExpiry} days` : `${daysUntilExpiry} days left`;
  const label = state === "DUE_SOON" ? "Due soon" : state[0] + state.slice(1).toLowerCase();
  return <span className="inline-flex flex-col items-start gap-0.5"><span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${styles}`}>{label}</span><span className="text-[11px] text-slate-500">{helper}</span></span>;
}

export function LicenseStatusBadge({ status }: { status: LicenseStatus }) {
  const styles = status === "ACTIVE" ? "bg-emerald-50 text-emerald-800 ring-emerald-600/15" : status === "PENDING_RENEWAL" ? "bg-blue-50 text-blue-800 ring-blue-600/15" : "bg-slate-100 text-slate-600 ring-slate-500/15";
  const label = status === "INACTIVE" ? "Archived" : status === "PENDING_RENEWAL" ? "Pending renewal" : "Active";
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${styles}`}>{label}</span>;
}

export function utcDateInput(value: string): string {
  return value.slice(0, 10);
}

export function displayUtcDate(value: string): string {
  return utcDateInput(value);
}
