import test from "node:test";
import assert from "node:assert/strict";
import { getCertificateExpiry, getCertificateExpiryRange } from "../services/certificate-expiry.js";

const now = new Date("2026-01-01T18:30:00Z");
test("certificate expiry calculation uses UTC inclusive 30-day window and supports no expiry", () => {
  assert.deepEqual(getCertificateExpiry(null, now), { expiryState: "NO_EXPIRY", daysUntilExpiry: null });
  assert.equal(getCertificateExpiry(new Date("2025-12-31T00:00:00Z"), now).expiryState, "EXPIRED");
  assert.equal(getCertificateExpiry(new Date("2026-01-31T00:00:00Z"), now).expiryState, "DUE_SOON");
  assert.equal(getCertificateExpiry(new Date("2026-02-01T00:00:00Z"), now).expiryState, "VALID");
  assert.equal(getCertificateExpiry(new Date("2025-12-31T00:00:00Z"), now).daysUntilExpiry, -1);
});

test("certificate expiry query ranges match the expiry classification", () => {
  assert.deepEqual(getCertificateExpiryRange("EXPIRED", now), { $lt: new Date("2026-01-01T00:00:00Z") });
  assert.deepEqual(getCertificateExpiryRange("DUE_SOON", now), { $gte: new Date("2026-01-01T00:00:00Z"), $lt: new Date("2026-02-01T00:00:00Z") });
  assert.deepEqual(getCertificateExpiryRange("VALID", now), { $gte: new Date("2026-02-01T00:00:00Z") });
});
