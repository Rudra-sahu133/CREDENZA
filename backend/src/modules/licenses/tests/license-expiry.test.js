import test from "node:test";
import assert from "node:assert/strict";
import { getExpiryDateRange, getLicenseExpiry } from "../services/license-expiry.js";

const now = new Date("2026-05-10T18:30:00.000Z");
test("computed expiry state handles yesterday, today, 30 days, and 31 days", () => {
  assert.deepEqual(getLicenseExpiry("2026-05-09", now), { expiryState: "EXPIRED", daysUntilExpiry: -1 });
  assert.deepEqual(getLicenseExpiry("2026-05-10", now), { expiryState: "DUE_SOON", daysUntilExpiry: 0 });
  assert.deepEqual(getLicenseExpiry("2026-06-09", now), { expiryState: "DUE_SOON", daysUntilExpiry: 30 });
  assert.deepEqual(getLicenseExpiry("2026-06-10", now), { expiryState: "VALID", daysUntilExpiry: 31 });
});

test("expiry date ranges use UTC calendar boundaries", () => {
  assert.deepEqual(getExpiryDateRange("EXPIRED", now), { $lt: new Date("2026-05-10T00:00:00.000Z") });
  assert.deepEqual(getExpiryDateRange("DUE_SOON", now), { $gte: new Date("2026-05-10T00:00:00.000Z"), $lte: new Date("2026-06-09T00:00:00.000Z") });
  assert.deepEqual(getExpiryDateRange("VALID", now), { $gt: new Date("2026-06-09T00:00:00.000Z") });
});
