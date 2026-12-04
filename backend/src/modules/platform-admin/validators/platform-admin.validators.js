import { AppError } from "../../../utils/app-error.js";

const OBJECT_ID = /^[a-f\d]{24}$/iu;
const ORG_STATUSES = new Set(["ALL", "ACTIVE", "INACTIVE", "PROVISIONING"]);

function parsePositiveInt(value, fallback, max, name) {
  if (value === undefined || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
    throw new AppError(400, `${name} must be an integer between 1 and ${max}.`, "INVALID_QUERY");
  }
  return parsed;
}

export function validatePlatformId(value, label = "record") {
  if (typeof value !== "string" || !OBJECT_ID.test(value)) {
    throw new AppError(400, `A valid ${label} ID is required.`, "INVALID_ID");
  }
  return value;
}

export function validateOrganizationListQuery(query = {}) {
  const page = parsePositiveInt(query.page, 1, 10_000, "page");
  const limit = parsePositiveInt(query.limit, 20, 100, "limit");
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 120) : "";
  const statusRaw = typeof query.status === "string" ? query.status.trim().toUpperCase() : "ALL";
  if (!ORG_STATUSES.has(statusRaw)) {
    throw new AppError(400, "Status filter must be ALL, ACTIVE, INACTIVE, or PROVISIONING.", "INVALID_QUERY");
  }
  return { page, limit, q, status: statusRaw };
}

export function validateUserListQuery(query = {}) {
  const page = parsePositiveInt(query.page, 1, 10_000, "page");
  const limit = parsePositiveInt(query.limit, 20, 100, "limit");
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 120) : "";
  return { page, limit, q };
}

export function validateActivityQuery(query = {}) {
  const limit = parsePositiveInt(query.limit, 20, 50, "limit");
  return { limit };
}
