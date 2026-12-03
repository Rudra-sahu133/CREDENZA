"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Professional } from "@/types/professional";
import type { License } from "@/types/license";
import type { Certificate } from "@/types/certificate";
import { LicenseApiError, listLicenses } from "@/services/licenses";
import { ExpiryBadge } from "@/components/licenses/license-badges";
import { CertificateApiError, listCertificates } from "@/services/certificates";
import { CertificateExpiryBadge, certificateDate } from "@/components/certificates/certificate-badges";
import type { CourseAssignment } from "@/types/course";
import { CourseApiError, listCourseAssignments } from "@/services/courses";
import { AssignmentStatusBadge } from "@/components/courses/course-components";
import { ProfessionalStatusBadge } from "@/components/professionals/professional-status-badge";

function Detail({ label, value }: { label: string; value: string | null }) {
  return <div className="min-w-0"><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm font-medium text-slate-900">{value || "Not provided"}</dd></div>;
}

export function ProfessionalDetails({ professional, onEdit, canEdit }: { professional: Professional; onEdit?: () => void; canEdit: boolean }) {
  const router = useRouter();
  const [licenses, setLicenses] = useState<License[]>([]);
  const [licensesLoading, setLicensesLoading] = useState(true);
  const [licensesError, setLicensesError] = useState<string | null>(null);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [certificatesLoading, setCertificatesLoading] = useState(true);
  const [certificatesError, setCertificatesError] = useState<string | null>(null);
  const [courseAssignments, setCourseAssignments] = useState<CourseAssignment[]>([]);
  const [courseAssignmentsLoading, setCourseAssignmentsLoading] = useState(true);
  const [courseAssignmentsError, setCourseAssignmentsError] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void listLicenses({ professionalId: professional.id, status: "ALL", limit: 100 }, controller.signal).then((result) => setLicenses(result.licenses)).catch((cause: unknown) => {
      if (!controller.signal.aborted && cause instanceof LicenseApiError && cause.status === 401) router.replace("/login");
      else if (!controller.signal.aborted && cause instanceof LicenseApiError && ["ACTIVE_ORGANIZATION_REQUIRED", "ORGANIZATION_ACCESS_DENIED", "ORGANIZATION_MEMBERSHIP_REQUIRED"].includes(cause.code ?? "")) router.replace("/organizations/select");
      else if (!controller.signal.aborted) setLicensesError(cause instanceof LicenseApiError ? cause.message : "Unable to load this professional's licenses.");
    }).finally(() => { if (!controller.signal.aborted) setLicensesLoading(false); });
    return () => controller.abort();
  }, [professional.id, router]);
  useEffect(() => {
    const controller = new AbortController();
    void listCourseAssignments({ professionalId: professional.id, status: "ALL", limit: 100 }, controller.signal).then((result) => setCourseAssignments(result.assignments)).catch((cause: unknown) => {
      if (!controller.signal.aborted && cause instanceof CourseApiError && cause.status === 401) router.replace("/login");
      else if (!controller.signal.aborted && cause instanceof CourseApiError && ["ACTIVE_ORGANIZATION_REQUIRED", "ORGANIZATION_ACCESS_DENIED", "ORGANIZATION_MEMBERSHIP_REQUIRED"].includes(cause.code ?? "")) router.replace("/organizations/select");
      else if (!controller.signal.aborted) setCourseAssignmentsError(cause instanceof CourseApiError ? cause.message : "Unable to load this professional's course history.");
    }).finally(() => { if (!controller.signal.aborted) setCourseAssignmentsLoading(false); });
    return () => controller.abort();
  }, [professional.id, router]);
  useEffect(() => {
    const controller = new AbortController();
    void listCertificates({ professionalId: professional.id, status: "ALL", limit: 100 }, controller.signal).then((result) => setCertificates(result.certificates)).catch((cause: unknown) => {
      if (!controller.signal.aborted && cause instanceof CertificateApiError && cause.status === 401) router.replace("/login");
      else if (!controller.signal.aborted && cause instanceof CertificateApiError && ["ACTIVE_ORGANIZATION_REQUIRED", "ORGANIZATION_ACCESS_DENIED", "ORGANIZATION_MEMBERSHIP_REQUIRED"].includes(cause.code ?? "")) router.replace("/organizations/select");
      else if (!controller.signal.aborted) setCertificatesError(cause instanceof CertificateApiError ? cause.message : "Unable to load this professional's certificates.");
    }).finally(() => { if (!controller.signal.aborted) setCertificatesLoading(false); });
    return () => controller.abort();
  }, [professional.id, router]);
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
        <Detail label="Profession" value={professional.profession === "ATTORNEY" ? "Attorney" : professional.profession ?? null} />
        <Detail label="Job title" value={professional.jobTitle} />
        <Detail label="Created" value={new Date(professional.createdAt).toLocaleString()} />
        <Detail label="Last updated" value={new Date(professional.updatedAt).toLocaleString()} />
      </dl>
      <section className="border-t border-slate-100 py-5"><div className="flex items-center justify-between gap-3"><h4 className="text-sm font-semibold text-slate-900">Licenses</h4><Link href="/licenses" className="text-xs font-semibold text-blue-800 hover:underline">View all licenses</Link></div>{licensesLoading ? <p role="status" className="mt-3 text-sm text-slate-500">Loading licenses...</p> : licensesError ? <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{licensesError}</p> : licenses.length === 0 ? <p className="mt-3 text-sm text-slate-500">No licenses are recorded for this professional.</p> : <ul className="mt-3 divide-y divide-slate-100">{licenses.map((license) => <li key={license.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-sm font-medium text-slate-900">{license.licenseType} · {license.licenseNumber}</p><p className="mt-1 text-xs text-slate-500">Expires {license.expiryDate.slice(0, 10)} · {license.status === "INACTIVE" ? "Archived" : license.status === "PENDING_RENEWAL" ? "Pending renewal" : "Active"}</p></div><ExpiryBadge state={license.expiryState} daysUntilExpiry={license.daysUntilExpiry} /></li>)}</ul>}</section>
      <section className="border-t border-slate-100 py-5"><div className="flex items-center justify-between gap-3"><h4 className="text-sm font-semibold text-slate-900">Certificates</h4><Link href="/certificates" className="text-xs font-semibold text-blue-800 hover:underline">View all certificates</Link></div>{certificatesLoading ? <p role="status" className="mt-3 text-sm text-slate-500">Loading certificates...</p> : certificatesError ? <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{certificatesError}</p> : certificates.length === 0 ? <p className="mt-3 text-sm text-slate-500">No certificates are recorded for this professional.</p> : <ul className="mt-3 divide-y divide-slate-100">{certificates.map((certificate) => <li key={certificate.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-sm font-medium text-slate-900">{certificate.certificateName}{certificate.certificateNumber ? ` · ${certificate.certificateNumber}` : ""}</p><p className="mt-1 text-xs text-slate-500">{certificate.issuingOrganization} · Expires {certificateDate(certificate.expiryDate)} · {certificate.status === "INACTIVE" ? "Archived" : "Active"}</p></div><CertificateExpiryBadge state={certificate.expiryState} daysUntilExpiry={certificate.daysUntilExpiry} /></li>)}</ul>}</section>
      <section className="border-t border-slate-100 py-5"><div className="flex items-center justify-between gap-3"><h4 className="text-sm font-semibold text-slate-900">Courses</h4><Link href="/courses" className="text-xs font-semibold text-blue-800 hover:underline">View course assignments</Link></div>{courseAssignmentsLoading ? <p role="status" className="mt-3 text-sm text-slate-500">Loading course history...</p> : courseAssignmentsError ? <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{courseAssignmentsError}</p> : courseAssignments.length === 0 ? <p className="mt-3 text-sm text-slate-500">No course assignments are recorded for this professional.</p> : <ul className="mt-3 divide-y divide-slate-100">{courseAssignments.map((assignment) => <li key={assignment.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-sm font-medium text-slate-900">{assignment.course?.name ?? "Course unavailable"}</p><p className="mt-1 text-xs text-slate-500">{assignment.creditsEarned} credits earned{assignment.completionDate ? ` · Completed ${assignment.completionDate.slice(0, 10)}` : assignment.startDate ? ` · Started ${assignment.startDate.slice(0, 10)}` : ""}</p></div><AssignmentStatusBadge status={assignment.status}/></li>)}</ul>}</section>
      {canEdit && onEdit && <div className="flex justify-end border-t border-slate-100 pt-4"><button type="button" onClick={onEdit} className="min-h-10 rounded-xl bg-[#173b70] px-4 text-sm font-semibold text-white hover:bg-[#10264a]">Edit professional</button></div>}
    </div>
  );
}
