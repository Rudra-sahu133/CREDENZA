import { AppError } from "../../../utils/app-error.js";

const ROLES = new Set(["ORG_ADMIN", "OPERATIONS", "STAFF"]);

export function normalizeInvitationEmail(value) {
  if (typeof value !== "string") throw new AppError(400, "A valid email address is required.");
  const email = value.trim().toLowerCase();
  if (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError(400, "A valid email address is required.");
  }
  return email;
}

export function validateCreateInvitationBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new AppError(400, "A JSON object is required.");
  const unexpected = Object.keys(body).filter((key) => !["email", "role"].includes(key));
  if (unexpected.length) throw new AppError(400, "Only email and role may be provided.");
  const email = normalizeInvitationEmail(body.email);
  const role = typeof body.role === "string" ? body.role.trim().toUpperCase() : "";
  if (!ROLES.has(role)) throw new AppError(400, "Role must be ORG_ADMIN, OPERATIONS, or STAFF.");
  return { email, role };
}

export function validateInvitationToken(value) {
  if (typeof value !== "string" || value.length < 40 || value.length > 128 || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new AppError(400, "A valid invitation token is required.");
  }
  return value;
}

export function validateObjectId(value, field = "invitation") {
  if (typeof value !== "string" || !/^[a-f\d]{24}$/i.test(value)) {
    throw new AppError(400, `A valid ${field} ID is required.`);
  }
  return value;
}
