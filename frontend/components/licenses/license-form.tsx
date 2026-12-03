"use client";

import { useState, type FormEvent } from "react";
import type { ActiveProfessionalOption, License, LicenseInput } from "@/types/license";
import { utcDateInput } from "@/components/licenses/license-badges";

const fieldClass = "mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50";

export function LicenseForm({ license, professionals, submitting, error, onCancel, onSave }: {
  license?: License;
  professionals: ActiveProfessionalOption[];
  submitting: boolean;
  error: string | null;
  onCancel: () => void;
  onSave: (input: LicenseInput) => Promise<void>;
}) {
  const [professionalId, setProfessionalId] = useState(license?.professional?.id ?? "");
  const [licenseType, setLicenseType] = useState(license?.licenseType ?? "");
  const [licenseNumber, setLicenseNumber] = useState(license?.licenseNumber ?? "");
  const [issuingAuthority, setIssuingAuthority] = useState(license?.issuingAuthority ?? "");
  const [jurisdiction, setJurisdiction] = useState(license?.jurisdiction ?? "");
  const [issueDate, setIssueDate] = useState(license ? utcDateInput(license.issueDate) : "");
  const [expiryDate, setExpiryDate] = useState(license ? utcDateInput(license.expiryDate) : "");
  const [status, setStatus] = useState<"ACTIVE" | "PENDING_RENEWAL">(license?.status === "PENDING_RENEWAL" ? "PENDING_RENEWAL" : "ACTIVE");
  const [validationError, setValidationError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!license && !professionalId) return setValidationError("Select a professional.");
    if (!licenseType.trim() || !licenseNumber.trim() || !issuingAuthority.trim() || !jurisdiction.trim() || !issueDate || !expiryDate) return setValidationError("Complete all required fields.");
    if (expiryDate < issueDate) return setValidationError("Expiry date must be on or after the issue date.");
    setValidationError(null);
    await onSave({
      ...(!license ? { professionalId } : {}), licenseType: licenseType.trim(), licenseNumber: licenseNumber.trim(),
      issuingAuthority: issuingAuthority.trim(), jurisdiction: jurisdiction.trim(), issueDate, expiryDate,
      ...(license ? { status } : {}),
    });
  }

  return <form onSubmit={(event) => void submit(event)} className="space-y-5">
    {(validationError || error) && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{validationError ?? error}</div>}
    <div className="grid gap-4 sm:grid-cols-2">
      {!license && <label className="text-sm font-medium text-slate-700 sm:col-span-2">Professional <span className="text-red-600">*</span><select required value={professionalId} onChange={(event) => setProfessionalId(event.target.value)} className={fieldClass}><option value="">Select a professional</option>{professionals.map((professional) => <option key={professional.id} value={professional.id}>{professional.lastName}, {professional.firstName}</option>)}</select></label>}
      <label className="text-sm font-medium text-slate-700">License type <span className="text-red-600">*</span><input required maxLength={120} value={licenseType} onChange={(event) => setLicenseType(event.target.value)} className={fieldClass} /></label>
      <label className="text-sm font-medium text-slate-700">License number <span className="text-red-600">*</span><input required maxLength={100} value={licenseNumber} onChange={(event) => setLicenseNumber(event.target.value)} className={fieldClass} /></label>
      <label className="text-sm font-medium text-slate-700">Issuing authority <span className="text-red-600">*</span><input required maxLength={160} value={issuingAuthority} onChange={(event) => setIssuingAuthority(event.target.value)} className={fieldClass} /></label>
      <label className="text-sm font-medium text-slate-700">Jurisdiction <span className="text-red-600">*</span><input required maxLength={100} value={jurisdiction} onChange={(event) => setJurisdiction(event.target.value)} className={fieldClass} /></label>
      <label className="text-sm font-medium text-slate-700">Issue date <span className="text-red-600">*</span><input required type="date" value={issueDate} onChange={(event) => setIssueDate(event.target.value)} className={fieldClass} /></label>
      <label className="text-sm font-medium text-slate-700">Expiry date <span className="text-red-600">*</span><input required type="date" value={expiryDate} onChange={(event) => setExpiryDate(event.target.value)} className={fieldClass} /></label>
      {license && <label className="text-sm font-medium text-slate-700">Status<select value={status} onChange={(event) => setStatus(event.target.value as typeof status)} className={fieldClass}><option value="ACTIVE">Active</option><option value="PENDING_RENEWAL">Pending renewal</option></select></label>}
    </div>
    <div className="flex justify-end gap-3 border-t border-slate-100 pt-4"><button type="button" disabled={submitting} onClick={onCancel} className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 disabled:opacity-50">Cancel</button><button type="submit" disabled={submitting} className="min-h-10 rounded-xl bg-[#173b70] px-5 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-60">{submitting ? "Saving..." : license ? "Save changes" : "Add license"}</button></div>
  </form>;
}
