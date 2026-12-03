"use client";

import { useState, type FormEvent } from "react";
import type { Professional, ProfessionalInput } from "@/types/professional";
import type { Profession } from "@/types/professional";

type Props = {
  professional?: Professional | null;
  submitting: boolean;
  error: string | null;
  onCancel: () => void;
  onSave: (input: ProfessionalInput) => Promise<void>;
};

const fieldClass = "mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-700 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50";

export function ProfessionalForm({ professional, submitting, error, onCancel, onSave }: Props) {
  const [firstName, setFirstName] = useState(professional?.firstName ?? "");
  const [lastName, setLastName] = useState(professional?.lastName ?? "");
  const [email, setEmail] = useState(professional?.email ?? "");
  const [phone, setPhone] = useState(professional?.phone ?? "");
  const [jobTitle, setJobTitle] = useState(professional?.jobTitle ?? "");
  const [department, setDepartment] = useState(professional?.department ?? "");
  const [employeeId, setEmployeeId] = useState(professional?.employeeId ?? "");
  const [profession, setProfession] = useState<Profession | "">(professional?.profession ?? "");
  const [validationError, setValidationError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const first = firstName.trim();
    const last = lastName.trim();
    if (!first || !last) {
      setValidationError("First name and last name are required.");
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email.trim())) {
      setValidationError("Enter a valid email address.");
      return;
    }
    setValidationError(null);
    await onSave({
      firstName: first,
      lastName: last,
      email: email.trim(),
      phone: phone.trim(),
      jobTitle: jobTitle.trim(),
      department: department.trim(),
      employeeId: employeeId.trim().toUpperCase(),
      profession: profession || null,
    });
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-5">
      {(validationError || error) && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-5 text-red-800">{validationError ?? error}</div>}
      <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
        <label className="block text-sm font-medium text-slate-700">First name <span className="text-red-600">*</span><input autoComplete="given-name" required maxLength={80} value={firstName} onChange={(event) => setFirstName(event.target.value)} className={fieldClass} /></label>
        <label className="block text-sm font-medium text-slate-700">Last name <span className="text-red-600">*</span><input autoComplete="family-name" required maxLength={80} value={lastName} onChange={(event) => setLastName(event.target.value)} className={fieldClass} /></label>
        <label className="block text-sm font-medium text-slate-700">Email address<input type="email" autoComplete="email" maxLength={320} value={email} onChange={(event) => setEmail(event.target.value)} className={fieldClass} placeholder="name@organization.com" /></label>
        <label className="block text-sm font-medium text-slate-700">Phone number<input type="tel" autoComplete="tel" maxLength={40} value={phone} onChange={(event) => setPhone(event.target.value)} className={fieldClass} placeholder="Optional" /></label>
        <label className="block text-sm font-medium text-slate-700">Job title<input maxLength={120} value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} className={fieldClass} placeholder="Optional" /></label>
        <label className="block text-sm font-medium text-slate-700">Department<input maxLength={120} value={department} onChange={(event) => setDepartment(event.target.value)} className={fieldClass} placeholder="Optional" /></label>
        <label className="block text-sm font-medium text-slate-700">Profession<select value={profession} onChange={(event) => setProfession(event.target.value as Profession | "")} className={fieldClass}><option value="">None</option><option value="CPA">CPA</option><option value="ATTORNEY">Attorney</option><option value="OTHER">Other</option></select></label>
        <label className="block text-sm font-medium text-slate-700 sm:col-span-2">Employee ID<input maxLength={80} value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} className={`${fieldClass} uppercase`} placeholder="Optional" /><span className="mt-1 block text-xs font-normal text-slate-500">Employee IDs are unique within your organization.</span></label>
      </div>
      <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
        <button type="button" disabled={submitting} onClick={onCancel} className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
        <button type="submit" disabled={submitting} className="min-h-10 rounded-xl bg-[#173b70] px-5 text-sm font-semibold text-white hover:bg-[#10264a] disabled:cursor-wait disabled:opacity-60">{submitting ? "Saving..." : professional ? "Save changes" : "Add professional"}</button>
      </div>
    </form>
  );
}
