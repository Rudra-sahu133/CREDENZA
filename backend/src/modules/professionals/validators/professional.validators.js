import { AppError } from "../../../utils/app-error.js";

const PROFESSIONS = new Set(["CPA", "ATTORNEY", "OTHER"]);
const CREATE_FIELDS = new Set(["firstName", "lastName", "email", "phone", "jobTitle", "department", "employeeId", "profession"]);
const UPDATE_FIELDS = CREATE_FIELDS;
const SORT_FIELDS = new Set(["firstName", "lastName", "createdAt", "status"]);
const STATUSES = new Set(["ACTIVE", "INACTIVE", "ALL"]);

function validateObject(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new AppError(400, "A JSON object is required.");
}

function normalizeText(value, field, { required = false, max = 120, lower = false, upper = false } = {}) {
  if (value === undefined || value === null) {
    if (required) throw new AppError(400, `${field} is required.`);
    return null;
  }
  if (typeof value !== "string") throw new AppError(400, `${field} must be text.`);
  const normalized = value.normalize("NFKC").trim().replace(/\s+/gu, " ");
  if (required && !normalized) throw new AppError(400, `${field} is required.`);
  if (normalized.length > max) throw new AppError(400, `${field} must be ${max} characters or fewer.`);
  if (/[\u0000-\u001f\u007f]/u.test(normalized)) throw new AppError(400, `${field} contains unsupported characters.`);
  if (!normalized) return null;
  return upper ? normalized.toUpperCase() : lower ? normalized.toLowerCase() : normalized;
}

function validateProfessionalFields(body, allowed, partial) {
  validateObject(body);
  if (Object.keys(body).some((key) => !allowed.has(key))) {
    throw new AppError(400, "The request contains unsupported professional fields.");
  }
  if (partial && Object.keys(body).length === 0) throw new AppError(400, "At least one professional field must be provided.");

  const limits = { firstName: 80, lastName: 80, email: 320, phone: 40, jobTitle: 120, department: 120, employeeId: 80 };
  const result = {};
  for (const field of allowed) {
    if (partial && !Object.hasOwn(body, field)) continue;
    if (field === "profession") {
      const value = body[field];
      if (value === undefined || value === null || value === "") result[field] = null;
      else if (typeof value !== "string" || !PROFESSIONS.has(value)) throw new AppError(400, "Profession must be CPA, ATTORNEY, or OTHER.");
      else result[field] = value;
      continue;
    }
    result[field] = normalizeText(body[field], field, {
      required: ["firstName", "lastName"].includes(field) && (!partial || Object.hasOwn(body, field)),
      max: limits[field],
      lower: field === "email",
      upper: field === "employeeId",
    });
  }
  if (result.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(result.email)) {
    throw new AppError(400, "Email must be a valid email address.");
  }
  return result;
}

export function validateCreateProfessionalBody(body) {
  return validateProfessionalFields(body, CREATE_FIELDS, false);
}

export function validateUpdateProfessionalBody(body) {
  return validateProfessionalFields(body, UPDATE_FIELDS, true);
}

export function validateProfessionalId(value) {
  if (typeof value !== "string" || !/^[a-f\d]{24}$/iu.test(value)) throw new AppError(400, "Professional ID is invalid.");
  return value;
}

function positiveInteger(value, field, fallback, max = Number.MAX_SAFE_INTEGER) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d+$/u.test(value)) throw new AppError(400, `${field} must be a positive integer.`);
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > max) throw new AppError(400, `${field} must be between 1 and ${max}.`);
  return number;
}

export function validateProfessionalListQuery(query = {}) {
  const allowed = new Set(["q", "status", "profession", "page", "limit", "sortBy", "sortOrder"]);
  if (!query || typeof query !== "object" || Array.isArray(query) || Object.keys(query).some((key) => !allowed.has(key))) {
    throw new AppError(400, "The list query contains unsupported fields.");
  }

  const status = query.status === undefined ? "ACTIVE" : typeof query.status === "string" ? query.status.toUpperCase() : "";
  if (!STATUSES.has(status)) throw new AppError(400, "Status must be ACTIVE, INACTIVE, or ALL.");
  const profession = query.profession === undefined ? null : typeof query.profession === "string" ? query.profession : "";
  if (profession !== null && !PROFESSIONS.has(profession)) throw new AppError(400, "Profession must be CPA, ATTORNEY, or OTHER.");
  const sortBy = query.sortBy ?? "createdAt";
  if (typeof sortBy !== "string" || !SORT_FIELDS.has(sortBy)) throw new AppError(400, "The requested sort field is not supported.");
  const sortOrder = query.sortOrder === undefined ? "desc" : typeof query.sortOrder === "string" ? query.sortOrder.toLowerCase() : "";
  if (!new Set(["asc", "desc"]).has(sortOrder)) throw new AppError(400, "Sort order must be asc or desc.");
  const q = normalizeText(query.q, "Search", { max: 100 });

  return {
    q,
    status,
    profession,
    page: positiveInteger(query.page, "Page", 1),
    limit: positiveInteger(query.limit, "Limit", 20, 100),
    sortBy,
    sortOrder,
  };
}
