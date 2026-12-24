import test from "node:test";
import assert from "node:assert/strict";
import type { PlatformDailyAcquisition, PlatformReports } from "../types/super-admin.ts";

const { buildDailyAcquisitionCsv, buildPlatformReportCsv } =
  (await import(new URL("./super-admin-reports.ts", import.meta.url).href)) as typeof import("./super-admin-reports");

test("buildPlatformReportCsv exports aggregate platform metrics without PII", () => {
  const sample: PlatformReports = {
    generatedAt: "2026-06-15T12:00:00.000Z",
    growth: {
      last7Days: { users: 2, organizations: 1, memberships: 3, invitations: 4 },
      last30Days: { users: 5, organizations: 2, memberships: 7, invitations: 9 },
    },
    workspaces: {
      personal: { total: 4, active: 3, inactive: 1, provisioning: 0 },
      organization: { total: 2, active: 2, inactive: 0, provisioning: 0 },
    },
    compliance: {
      professionals: { total: 10, active: 8, inactive: 2 },
      licenses: { total: 12, active: 7, pendingRenewal: 2, inactive: 3, expired: 1, expiringWithin30Days: 2 },
      certificates: { total: 6, active: 5, inactive: 1, expired: 1, expiringWithin30Days: 1 },
    },
    training: {
      courses: { total: 4, active: 3, inactive: 1 },
      assignments: { total: 8, notStarted: 2, inProgress: 2, completed: 3, cancelled: 1, completionRate: 42.9 },
    },
    invitations: { total: 9, pending: 2, accepted: 4, rejected: 1, expired: 1, revoked: 1, acceptanceRate: 44.4 },
  };

  const csv = buildPlatformReportCsv(sample);
  const lines = csv.split("\n");
  assert.equal(lines[0], "Category,Metric,Value");
  assert.ok(lines.some((line) => line === "Compliance,Licenses Expiring Within 30 Days,2"));
  assert.ok(lines.some((line) => line === "Training,Assignment Completion Rate (%),42.9"));
  assert.ok(lines.some((line) => line === "Invitations,Acceptance Rate (%),44.4"));
  assert.equal(lines.length, 44);
});

test("buildDailyAcquisitionCsv exports UTC daily acquisition rows and deltas without PII", () => {
  const sample: PlatformDailyAcquisition = {
    generatedAt: "2026-06-15T12:00:00.000Z",
    source: "DATABASE_TIMESTAMPS",
    days: 7,
    totals: {
      users: 7,
      organizations: 3,
      todayUsers: 4,
      previousDayUsers: 3,
      usersDayOverDayDelta: 1,
      todayOrganizations: 2,
      previousDayOrganizations: 1,
      organizationsDayOverDayDelta: 1,
    },
    series: [
      {
        date: "2026-06-14",
        users: 3,
        organizations: 1,
        total: 4,
        previousDayUsers: 0,
        usersDelta: 3,
        previousDayOrganizations: 0,
        organizationsDelta: 1,
      },
      {
        date: "2026-06-15",
        users: 4,
        organizations: 2,
        total: 6,
        previousDayUsers: 3,
        usersDelta: 1,
        previousDayOrganizations: 1,
        organizationsDelta: 1,
      },
    ],
  };

  const csv = buildDailyAcquisitionCsv(sample);
  const lines = csv.split("\n");
  assert.equal(
    lines[0],
    "Date (UTC),New Users,Previous Day Users,Users Change,New Organizations,Previous Day Organizations,Organizations Change,Total",
  );
  assert.equal(lines[1], "2026-06-14,3,0,3,1,0,1,4");
  assert.equal(lines[2], "2026-06-15,4,3,1,2,1,1,6");
});
