import type { Professional } from "@/types/professional";
import { ProfessionalStatusBadge } from "@/components/professionals/professional-status-badge";

function Detail({ label, value }: { label: string; value: string | null }) {
  return <div className="min-w-0"><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm font-medium text-slate-900">{value || "Not provided"}</dd></div>;
}

export function ProfessionalDetails({ professional, onEdit, canEdit }: { professional: Professional; onEdit?: () => void; canEdit: boolean }) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 pb-5">
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-sm font-bold text-[#173b70]">{`${professional.firstName[0] ?? ""}${professional.lastName[0] ?? ""}`.toUpperCase()}</div>
        <div className="min-w-0 flex-1"><h3 className="truncate text-lg font-semibold">{professional.firstName} {professional.lastName}</h3><p className="mt-0.5 truncate text-sm text-slate-500">{professional.jobTitle || "Professional"}{professional.department ? ` · ${professional.department}` : ""}</p></div>
        <ProfessionalStatusBadge status={professional.status} />
      </div>
      <dl className="grid gap-x-6 gap-y-5 py-5 sm:grid-cols-2">
        <Detail label="Email" value={professional.email} />
        <Detail label="Phone" value={professional.phone} />
        <Detail label="Employee ID" value={professional.employeeId} />
        <Detail label="Department" value={professional.department} />
        <Detail label="Job title" value={professional.jobTitle} />
        <Detail label="Created" value={new Date(professional.createdAt).toLocaleString()} />
        <Detail label="Last updated" value={new Date(professional.updatedAt).toLocaleString()} />
      </dl>
      {canEdit && onEdit && <div className="flex justify-end border-t border-slate-100 pt-4"><button type="button" onClick={onEdit} className="min-h-10 rounded-xl bg-[#173b70] px-4 text-sm font-semibold text-white hover:bg-[#10264a]">Edit professional</button></div>}
    </div>
  );
}
