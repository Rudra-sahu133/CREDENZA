import { AppError } from "../../../utils/app-error.js";

const CREATE_FIELDS = new Set(["professionalId", "licenseType", "licenseNumber", "issuingAuthority", "jurisdiction", "issueDate", "expiryDate"]);
const UPDATE_FIELDS = new Set(["licenseType", "licenseNumber", "issuingAuthority", "jurisdiction", "issueDate", "expiryDate", "status"]);
const STATUSES = new Set(["ACTIVE", "PENDING_RENEWAL", "INACTIVE", "ALL"]);
const EXPIRY_STATES = new Set(["VALID", "DUE_SOON", "EXPIRED"]);
const SORT_FIELDS = new Set(["expiryDate", "issueDate", "licenseType", "createdAt", "status"]);
const OBJECT_ID = /^[a-f\d]{24}$/iu;

function objectBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new AppError(400, "A JSON object is required.");
}

export function validateLicenseId(value, field = "License") {
  if (typeof value !== "string" || !OBJECT_ID.test(value)) throw new AppError(400, `${field} ID is invalid.`);
  return value;
}

export function validateLicenseDate(value, field) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) throw new AppError(400, `${field} must be an ISO date (YYYY-MM-DD).`);
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || year > 2200 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new AppError(400, `${field} must be a valid date between 1900 and 2200.`);
  }
  return date;
}

function text(value, field, { required = false, max, uppercase = false } = {}) {
  if (value === undefined || value === null) {
    if (required) throw new AppError(400, `${field} is required.`);
    return null;
  }
  if (typeof value !== "string") throw new AppError(400, `${field} must be text.`);
  const normalized = value.normalize("NFKC").trim().replace(/\s+/gu, " ");
  if (!normalized && required) throw new AppError(400, `${field} is required.`);
  if (normalized.length > max) throw new AppError(400, `${field} must be ${max} characters or fewer.`);
  if (/[\u0000-\u001f\u007f]/u.test(normalized)) throw new AppError(400, `${field} contains unsupported characters.`);
  return normalized ? uppercase ? normalized.toUpperCase() : normalized : null;
}

function validateDatePair(fields, current = {}) {
  const issueDate = fields.issueDate ?? current.issueDate;
  const expiryDate = fields.expiryDate ?? current.expiryDate;
  if (issueDate && expiryDate && expiryDate < issueDate) throw new AppError(400, "Expiry date must be on or after issue date.", "INVALID_DATE_RANGE");
}

function validateFields(body, allowed, { partial = false, current } = {}) {
  objectBody(body);
  if (Object.keys(body).some((key) => !allowed.has(key))) throw new AppError(400, "The request contains unsupported license fields.");
  if (partial && Object.keys(body).length === 0) throw new AppError(400, "At least one license field must be provided.");
  const result = {};
  const limits = { licenseType: 120, licenseNumber: 100, issuingAuthority: 160, jurisdiction: 100 };
  for (const field of allowed) {
    if (partial && !Object.hasOwn(body, field)) continue;
    if (field === "professionalId") {
      result.professionalId = validateLicenseId(body[field], "Professional");
    } else if (field === "issueDate" || field === "expiryDate") {
      result[field] = validateLicenseDate(body[field], field === "issueDate" ? "Issue date" : "Expiry date");
    } else if (field === "status") {
      if (!new Set(["ACTIVE", "PENDING_RENEWAL"]).has(body.status)) throw new AppError(400, "Status must be ACTIVE or PENDING_RENEWAL.");
      result.status = body.status;
    } else {
      result[field] = text(body[field], field, {
        required: ["licenseType", "licenseNumber", "issuingAuthority", "jurisdiction"].includes(field),
        max: limits[field], uppercase: ["licenseNumber", "jurisdiction"].includes(field),
      });
    }
  }
  validateDatePair(result, current);
  return result;
}

export function validateCreateLicenseBody(body) { return validateFields(body, CREATE_FIELDS); }
export function validateUpdateLicenseBody(body, current) { return validateFields(body, UPDATE_FIELDS, { partial: true, current }); }

export function validateRenewLicenseBody(body) {
  objectBody(body);
  if (Object.keys(body).some((key) => !["newExpiryDate", "notes"].includes(key))) throw new AppError(400, "The request contains unsupported renewal fields.");
  const newExpiryDate = validateLicenseDate(body.newExpiryDate, "New expiry date");
  const notes = text(body.notes, "Notes", { max: 500 });
  return { newExpiryDate, notes };
}

export function validateLicenseListQuery(query = {}) {
  const allowed = new Set(["search", "professionalId", "status", "expiryState", "page", "limit", "sortBy", "sortOrder"]);
  if (!query || typeof query !== "object" || Array.isArray(query) || Object.keys(query).some((key) => !allowed.has(key))) {
    throw new AppError(400, "The list query contains unsupported fields.");
  }
  const status = query.status === undefined ? "ACTIVE_AND_PENDING" : typeof query.status === "string" ? query.status.toUpperCase() : "";
  if (query.status !== undefined && !STATUSES.has(status)) throw new AppError(400, "Status must be ACTIVE, PENDING_RENEWAL, INACTIVE, or ALL.");
  const expiryState = query.expiryState === undefined ? null : typeof query.expiryState === "string" ? query.expiryState.toUpperCase() : "";
  if (expiryState && !EXPIRY_STATES.has(expiryState)) throw new AppError(400, "Expiry state must be VALID, DUE_SOON, or EXPIRED.");
  const sortBy = query.sortBy ?? "expiryDate";
  if (typeof sortBy !== "string" || !SORT_FIELDS.has(sortBy)) throw new AppError(400, "The requested sort field is not supported.");
  const sortOrder = query.sortOrder === undefined ? "asc" : typeof query.sortOrder === "string" ? query.sortOrder.toLowerCase() : "";
  if (!new Set(["asc", "desc"]).has(sortOrder)) throw new AppError(400, "Sort order must be asc or desc.");
  const search = query.search === undefined ? null : text(query.search, "Search", { max: 120 });
  const professionalId = query.professionalId === undefined ? null : validateLicenseId(query.professionalId, "Professional");
  const integer = (value, field, fallback, max = Number.MAX_SAFE_INTEGER) => {
    if (value === undefined) return fallback;
    if (typeof value !== "string" || !/^\d+$/u.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < 1 || Number(value) > max) {
      throw new AppError(400, `${field} must be between 1 and ${max}.`);
    }
    return Number(value);
  };
  return { search, professionalId, status, expiryState, page: integer(query.page, "Page", 1), limit: integer(query.limit, "Limit", 20, 100), sortBy, sortOrder };
}
