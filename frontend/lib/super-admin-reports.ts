import type { PlatformDailyAcquisition, PlatformReports } from "@/types/super-admin";

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, "\"\"")}"` : text;
}

export function buildPlatformReportCsv(reports: PlatformReports): string {
  const rows: Array<[string, string, string | number]> = [
    ["Report Metadata", "Generated At", reports.generatedAt],
    ["Growth (7 Days)", "New Users", reports.growth.last7Days.users],
    ["Growth (7 Days)", "New Organizations", reports.growth.last7Days.organizations],
    ["Growth (7 Days)", "New Memberships", reports.growth.last7Days.memberships],
    ["Growth (7 Days)", "New Invitations", reports.growth.last7Days.invitations],
    ["Growth (30 Days)", "New Users", reports.growth.last30Days.users],
    ["Growth (30 Days)", "New Organizations", reports.growth.last30Days.organizations],
    ["Growth (30 Days)", "New Memberships", reports.growth.last30Days.memberships],
    ["Growth (30 Days)", "New Invitations", reports.growth.last30Days.invitations],
    ["Workspaces", "Personal Total", reports.workspaces.personal.total],
    ["Workspaces", "Personal Active", reports.workspaces.personal.active],
    ["Workspaces", "Personal Inactive", reports.workspaces.personal.inactive],
    ["Workspaces", "Personal Provisioning", reports.workspaces.personal.provisioning],
    ["Workspaces", "Organization Total", reports.workspaces.organization.total],
    ["Workspaces", "Organization Active", reports.workspaces.organization.active],
    ["Workspaces", "Organization Inactive", reports.workspaces.organization.inactive],
    ["Workspaces", "Organization Provisioning", reports.workspaces.organization.provisioning],
    ["Compliance", "Professionals Active", reports.compliance.professionals.active],
    ["Compliance", "Professionals Inactive", reports.compliance.professionals.inactive],
    ["Compliance", "Licenses Active", reports.compliance.licenses.active],
    ["Compliance", "Licenses Pending Renewal", reports.compliance.licenses.pendingRenewal],
    ["Compliance", "Licenses Inactive", reports.compliance.licenses.inactive],
    ["Compliance", "Licenses Expired", reports.compliance.licenses.expired],
    ["Compliance", "Licenses Expiring Within 30 Days", reports.compliance.licenses.expiringWithin30Days],
    ["Compliance", "Certificates Active", reports.compliance.certificates.active],
    ["Compliance", "Certificates Inactive", reports.compliance.certificates.inactive],
    ["Compliance", "Certificates Expired", reports.compliance.certificates.expired],
    ["Compliance", "Certificates Expiring Within 30 Days", reports.compliance.certificates.expiringWithin30Days],
    ["Training", "Courses Active", reports.training.courses.active],
    ["Training", "Courses Inactive", reports.training.courses.inactive],
    ["Training", "Assignments Total", reports.training.assignments.total],
    ["Training", "Assignments Not Started", reports.training.assignments.notStarted],
    ["Training", "Assignments In Progress", reports.training.assignments.inProgress],
    ["Training", "Assignments Completed", reports.training.assignments.completed],
    ["Training", "Assignments Cancelled", reports.training.assignments.cancelled],
    ["Training", "Assignment Completion Rate (%)", reports.training.assignments.completionRate],
    ["Invitations", "Total", reports.invitations.total],
    ["Invitations", "Pending", reports.invitations.pending],
    ["Invitations", "Accepted", reports.invitations.accepted],
    ["Invitations", "Rejected", reports.invitations.rejected],
    ["Invitations", "Expired", reports.invitations.expired],
    ["Invitations", "Revoked", reports.invitations.revoked],
    ["Invitations", "Acceptance Rate (%)", reports.invitations.acceptanceRate],
  ];

  return [
    "Category,Metric,Value",
    ...rows.map(([category, metric, value]) => `${csvCell(category)},${csvCell(metric)},${csvCell(value)}`),
  ].join("\n");
}

export function buildDailyAcquisitionCsv(acquisition: PlatformDailyAcquisition): string {
  const header = "Date (UTC),New Users,Previous Day Users,Users Change,New Organizations,Previous Day Organizations,Organizations Change,Total";
  const rows = acquisition.series.map((point) => [
    csvCell(point.date),
    csvCell(point.users),
    csvCell(point.previousDayUsers),
    csvCell(point.usersDelta),
    csvCell(point.organizations),
    csvCell(point.previousDayOrganizations),
    csvCell(point.organizationsDelta),
    csvCell(point.total),
  ].join(","));
  return [header, ...rows].join("\n");
}
