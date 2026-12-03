const DAY_MS = 24 * 60 * 60 * 1000;
const startOfUtcDay = (date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

export function getCertificateExpiry(expiryDate, now = new Date()) {
  if (!expiryDate) return { expiryState: "NO_EXPIRY", daysUntilExpiry: null };
  const daysUntilExpiry = Math.floor((startOfUtcDay(expiryDate).getTime() - startOfUtcDay(now).getTime()) / DAY_MS);
  return { expiryState: daysUntilExpiry < 0 ? "EXPIRED" : daysUntilExpiry <= 30 ? "DUE_SOON" : "VALID", daysUntilExpiry };
}

export function getCertificateExpiryRange(state, now = new Date()) {
  const today = startOfUtcDay(now);
  const afterDueWindow = new Date(today.getTime() + 31 * DAY_MS);
  if (state === "EXPIRED") return { $lt: today };
  if (state === "DUE_SOON") return { $gte: today, $lt: afterDueWindow };
  if (state === "VALID") return { $gte: afterDueWindow };
  return null;
}
