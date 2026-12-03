import { AppError } from "../../../utils/app-error.js";

const CREATE_FIELDS = new Set(["professionalId", "certificateName", "certificateNumber", "issuingOrganization", "issueDate", "expiryDate", "description"]);
const UPDATE_FIELDS = new Set(["certificateName", "certificateNumber", "issuingOrganization", "issueDate", "expiryDate", "description"]);
const STATUSES = new Set(["ACTIVE", "INACTIVE", "ALL"]);
const EXPIRY_STATES = new Set(["VALID", "DUE_SOON", "EXPIRED", "NO_EXPIRY"]);
const SORT_FIELDS = new Set(["certificateName", "certificateNumber", "issueDate", "expiryDate", "createdAt", "status"]);
const OBJECT_ID = /^[a-f\d]{24}$/iu;

function objectBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new AppError(400, "A JSON object is required.");
}

export function validateCertificateId(value) {
  if (typeof value !== "string" || !OBJECT_ID.test(value)) throw new AppError(400, "Certificate ID is invalid.");
  return value;
}

function text(value, field, { required = false, max = 160, uppercase = false } = {}) {
  if (value === undefined || value === null) {
    if (required) throw new AppError(400, `${field} is required.`);
    return null;
  }
  if (typeof value !== "string") throw new AppError(400, `${field} must be text.`);
  const normalized = value.normalize("NFKC").trim().replace(/\s+/gu, " ");
  if (required && !normalized) throw new AppError(400, `${field} is required.`);
  if (normalized.length > max) throw new AppError(400, `${field} must be ${max} characters or fewer.`);
  if (/[\u0000-\u001f\u007f]/u.test(normalized)) throw new AppError(400, `${field} contains unsupported characters.`);
  return normalized ? uppercase ? normalized.toUpperCase() : normalized : null;
}

export function validateCertificateDate(value, field, { optional = false } = {}) {
  if (optional && (value === undefined || value === null || value === "")) return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) throw new AppError(400, `${field} must be an ISO date (YYYY-MM-DD).`);
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || year > 2200 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new AppError(400, `${field} must be a valid date between 1900 and 2200.`);
  }
  return date;
}

function validateFields(body, allowed, partial = false, current = {}) {
  objectBody(body);
  if (Object.keys(body).some((field) => !allowed.has(field))) throw new AppError(400, "The request contains unsupported certificate fields.");
  if (partial && Object.keys(body).length === 0) throw new AppError(400, "At least one certificate field must be provided.");
  const result = {};
  for (const field of allowed) {
    if (partial && !Object.hasOwn(body, field)) continue;
    if (field === "professionalId") {
      if (typeof body[field] !== "string" || !OBJECT_ID.test(body[field])) throw new AppError(400, "Professional ID is invalid.");
      result.professionalId = body[field];
    } else if (field === "issueDate" || field === "expiryDate") {
      result[field] = validateCertificateDate(body[field], field === "issueDate" ? "Issue date" : "Expiry date", { optional: field === "expiryDate" });
    } else {
      result[field] = text(body[field], field, {
        required: ["certificateName", "issuingOrganization"].includes(field),
        max: field === "certificateNumber" ? 120 : field === "description" ? 1000 : 160,
        uppercase: field === "certificateNumber",
      });
    }
  }
  const issueDate = result.issueDate ?? current.issueDate;
  const expiryDate = Object.hasOwn(result, "expiryDate") ? result.expiryDate : current.expiryDate;
  if (issueDate && expiryDate && expiryDate < issueDate) throw new AppError(400, "Expiry date must be on or after issue date.", "INVALID_DATE_RANGE");
  return result;
}

export const validateCreateCertificateBody = (body) => validateFields(body, CREATE_FIELDS);
export const validateUpdateCertificateBody = (body, current) => validateFields(body, UPDATE_FIELDS, true, current);

export function validateCertificateListQuery(query = {}) {
  const allowed = new Set(["search", "professionalId", "status", "expiryState", "page", "limit", "sortBy", "sortOrder"]);
  if (!query || typeof query !== "object" || Array.isArray(query) || Object.keys(query).some((key) => !allowed.has(key))) throw new AppError(400, "The list query contains unsupported fields.");
  const status = query.status === undefined ? "ACTIVE" : typeof query.status === "string" ? query.status.toUpperCase() : "";
  if (!STATUSES.has(status)) throw new AppError(400, "Status must be ACTIVE, INACTIVE, or ALL.");
  const expiryState = query.expiryState === undefined ? null : typeof query.expiryState === "string" ? query.expiryState.toUpperCase() : "";
  if (expiryState !== null && !EXPIRY_STATES.has(expiryState)) throw new AppError(400, "Expiry state must be VALID, DUE_SOON, EXPIRED, or NO_EXPIRY.");
  const professionalId = query.professionalId === undefined ? null : typeof query.professionalId === "string" && OBJECT_ID.test(query.professionalId) ? query.professionalId : (() => { throw new AppError(400, "Professional ID is invalid."); })();
  const sortBy = query.sortBy ?? "expiryDate";
  if (typeof sortBy !== "string" || !SORT_FIELDS.has(sortBy)) throw new AppError(400, "The requested sort field is not supported.");
  const sortOrder = query.sortOrder === undefined ? "asc" : typeof query.sortOrder === "string" ? query.sortOrder.toLowerCase() : "";
  if (!new Set(["asc", "desc"]).has(sortOrder)) throw new AppError(400, "Sort order must be asc or desc.");
  const integer = (value, field, fallback, max = Number.MAX_SAFE_INTEGER) => {
    if (value === undefined) return fallback;
    if (typeof value !== "string" || !/^\d+$/u.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < 1 || Number(value) > max) throw new AppError(400, `${field} must be between 1 and ${max}.`);
    return Number(value);
  };
  return { search: query.search === undefined ? null : text(query.search, "Search", { max: 120 }), professionalId, status, expiryState, page: integer(query.page, "Page", 1), limit: integer(query.limit, "Limit", 20, 100), sortBy, sortOrder };
}
