export const LICENSE_DUE_SOON_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export function utcDay(value) {
  const date = new Date(value);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function getLicenseExpiry(expiryDate, now = new Date()) {
  const daysUntilExpiry = Math.floor((utcDay(expiryDate).getTime() - utcDay(now).getTime()) / DAY_MS);
  const expiryState = daysUntilExpiry < 0 ? "EXPIRED" : daysUntilExpiry <= LICENSE_DUE_SOON_DAYS ? "DUE_SOON" : "VALID";
  return { expiryState, daysUntilExpiry };
}

export function getExpiryDateRange(expiryState, now = new Date()) {
  const today = utcDay(now);
  const afterThirtyDays = new Date(today.getTime() + LICENSE_DUE_SOON_DAYS * DAY_MS);
  if (expiryState === "EXPIRED") return { $lt: today };
  if (expiryState === "DUE_SOON") return { $gte: today, $lte: afterThirtyDays };
  if (expiryState === "VALID") return { $gt: afterThirtyDays };
  return null;
}
