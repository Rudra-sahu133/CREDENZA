import type { ProfessionalStatus } from "@/types/professional";

export function ProfessionalStatusBadge({ status }: { status: ProfessionalStatus }) {
  const classes = status === "ACTIVE" ? "bg-emerald-50 text-emerald-800 ring-emerald-600/15" : "bg-slate-100 text-slate-600 ring-slate-500/15";
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide ring-1 ring-inset ${classes}`}>{status === "ACTIVE" ? "Active" : "Archived"}</span>;
}
