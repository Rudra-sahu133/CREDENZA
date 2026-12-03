"use client";

import { useState, type FormEvent } from "react";
import type { Certificate, CertificateInput } from "@/types/certificate";

const field = "mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50";
const dateInput = (value: string | null | undefined) => value?.slice(0, 10) ?? "";

export function CertificateForm({ certificate, professionals, submitting, error, onCancel, onSave }: { certificate?: Certificate; professionals: { id: string; firstName: string; lastName: string }[]; submitting: boolean; error: string | null; onCancel: () => void; onSave: (input: CertificateInput) => Promise<void> }) {
  const [professionalId, setProfessionalId] = useState(certificate?.professional?.id ?? "");
  const [certificateName, setCertificateName] = useState(certificate?.certificateName ?? "");
  const [certificateNumber, setCertificateNumber] = useState(certificate?.certificateNumber ?? "");
  const [issuingOrganization, setIssuingOrganization] = useState(certificate?.issuingOrganization ?? "");
  const [issueDate, setIssueDate] = useState(dateInput(certificate?.issueDate));
  const [expiryDate, setExpiryDate] = useState(dateInput(certificate?.expiryDate));
  const [description, setDescription] = useState(certificate?.description ?? "");
  const [validationError, setValidationError] = useState<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!certificate && !professionalId) return setValidationError("Select a professional.");
    if (!certificateName.trim() || !issuingOrganization.trim() || !issueDate) return setValidationError("Complete the required fields.");
    if (expiryDate && expiryDate < issueDate) return setValidationError("Expiry date must be on or after the issue date.");
    setValidationError(null);
    await onSave({ ...(!certificate ? { professionalId } : {}), certificateName: certificateName.trim(), certificateNumber: certificateNumber.trim(), issuingOrganization: issuingOrganization.trim(), issueDate, expiryDate: expiryDate || "", description: description.trim() });
  }
  return <form onSubmit={(event) => void submit(event)} className="space-y-5">{(validationError || error) && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{validationError ?? error}</div>}<div className="grid gap-4 sm:grid-cols-2">{!certificate && <label className="text-sm font-medium text-slate-700 sm:col-span-2">Professional <span className="text-red-600">*</span><select required value={professionalId} onChange={(event) => setProfessionalId(event.target.value)} className={field}><option value="">Select a professional</option>{professionals.map((person) => <option key={person.id} value={person.id}>{person.lastName}, {person.firstName}</option>)}</select></label>}<label className="text-sm font-medium text-slate-700">Certificate name <span className="text-red-600">*</span><input required maxLength={160} value={certificateName} onChange={(event) => setCertificateName(event.target.value)} className={field}/></label><label className="text-sm font-medium text-slate-700">Certificate number <span className="text-slate-400">Optional</span><input maxLength={120} value={certificateNumber} onChange={(event) => setCertificateNumber(event.target.value)} className={field}/></label><label className="text-sm font-medium text-slate-700 sm:col-span-2">Issuing organization <span className="text-red-600">*</span><input required maxLength={160} value={issuingOrganization} onChange={(event) => setIssuingOrganization(event.target.value)} className={field}/></label><label className="text-sm font-medium text-slate-700">Issue date <span className="text-red-600">*</span><input required type="date" value={issueDate} onChange={(event) => setIssueDate(event.target.value)} className={field}/></label><label className="text-sm font-medium text-slate-700">Expiry date <span className="text-slate-400">Optional</span><input type="date" value={expiryDate} onChange={(event) => setExpiryDate(event.target.value)} className={field}/></label><label className="text-sm font-medium text-slate-700 sm:col-span-2">Description <span className="text-slate-400">Optional</span><textarea rows={3} maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} className={`${field} py-3`}/></label></div><div className="flex justify-end gap-3 border-t border-slate-100 pt-4"><button type="button" disabled={submitting} onClick={onCancel} className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 disabled:opacity-50">Cancel</button><button type="submit" disabled={submitting} className="min-h-10 rounded-xl bg-[#173b70] px-5 text-sm font-semibold text-white disabled:opacity-60">{submitting ? "Saving..." : certificate ? "Save changes" : "Add certificate"}</button></div></form>;
}
