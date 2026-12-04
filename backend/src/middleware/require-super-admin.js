import { AppError } from "../utils/app-error.js";

export function isSuperAdminUser(user, config) {
  if (!user || user.emailVerified !== true || typeof user.email !== "string") {
    return false;
  }
  const allowlist = Array.isArray(config?.superAdminEmails) ? config.superAdminEmails : [];
  if (!allowlist.length) return false;
  const normalized = user.email.trim().toLowerCase();
  return allowlist.some((entry) => typeof entry === "string" && entry.trim().toLowerCase() === normalized);
}

export function requireSuperAdmin(config) {
  return function superAdminGuard(req, _res, next) {
    if (!isSuperAdminUser(req.authenticatedUser, config)) {
      return next(new AppError(403, "Super Admin access is required.", "SUPER_ADMIN_REQUIRED"));
    }
    req.platformRole = "SUPER_ADMIN";
    return next();
  };
}
