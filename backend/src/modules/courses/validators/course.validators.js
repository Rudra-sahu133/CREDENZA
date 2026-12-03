import { AppError } from "../../../utils/app-error.js";

const CREATE_FIELDS = new Set(["name", "code", "provider", "description", "category", "creditsAvailable", "duration", "durationUnit"]);
const UPDATE_FIELDS = CREATE_FIELDS;
const SORT_FIELDS = new Set(["name", "code", "category", "creditsAvailable", "createdAt", "status"]);
const OBJECT_ID = /^[a-f\d]{24}$/iu;

function object(value) { if (!value || typeof value !== "object" || Array.isArray(value)) throw new AppError(400, "A JSON object is required."); }
function cleanText(value, field, { required = false, max = 160, uppercase = false } = {}) {
  if (value === undefined || value === null) { if (required) throw new AppError(400, `${field} is required.`); return null; }
  if (typeof value !== "string") throw new AppError(400, `${field} must be text.`);
  const normalized = value.normalize("NFKC").trim().replace(/\s+/gu, " ");
  if (required && !normalized) throw new AppError(400, `${field} is required.`);
  if (normalized.length > max || /[\u0000-\u001f\u007f]/u.test(normalized)) throw new AppError(400, `${field} is invalid or too long.`);
  return normalized ? uppercase ? normalized.toUpperCase() : normalized : null;
}
function fields(body, allowed, partial = false) {
  object(body);
  if (Object.keys(body).some((key) => !allowed.has(key))) throw new AppError(400, "The request contains unsupported course fields.");
  if (partial && !Object.keys(body).length) throw new AppError(400, "At least one course field must be provided.");
  const result = {};
  for (const key of allowed) {
    if (partial && !Object.hasOwn(body, key)) continue;
    if (["creditsAvailable", "duration"].includes(key)) {
      const value = body[key];
      if (key === "creditsAvailable" && value === undefined) { result.creditsAvailable = 0; continue; }
      if (key === "duration" && value === undefined) { result.duration = null; continue; }
      if (key === "duration" && (value === null || value === "")) { result.duration = null; continue; }
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > (key === "duration" ? 100000 : 10000)) throw new AppError(400, `${key} must be a non-negative number within the supported range.`);
      result[key] = value;
    } else if (key === "durationUnit") {
      const value = body[key] === undefined || body[key] === null || body[key] === "" ? null : typeof body[key] === "string" ? body[key].toUpperCase() : "";
      if (value !== null && !["HOURS", "DAYS", "WEEKS", "MONTHS"].includes(value)) throw new AppError(400, "Duration unit must be HOURS, DAYS, WEEKS, or MONTHS.");
      result.durationUnit = value;
    } else result[key] = cleanText(body[key], key, { required: key === "name", max: { name: 160, code: 80, provider: 160, description: 2000, category: 100 }[key], uppercase: key === "code" });
  }
  const duration = Object.hasOwn(result, "duration") ? result.duration : undefined;
  const unit = Object.hasOwn(result, "durationUnit") ? result.durationUnit : undefined;
  if ((duration === null && unit !== null) || (duration !== null && duration !== undefined && (unit === null || unit === undefined))) throw new AppError(400, "Duration and duration unit must be provided together.", "INVALID_DURATION");
  return result;
}

export const validateCreateCourseBody = (body) => fields(body, CREATE_FIELDS);
export const validateUpdateCourseBody = (body) => fields(body, UPDATE_FIELDS, true);

export function validateCourseId(value) { if (typeof value !== "string" || !OBJECT_ID.test(value)) throw new AppError(400, "Course ID is invalid."); return value; }

export function validateCourseListQuery(query = {}) {
  const allowed = new Set(["search", "category", "status", "page", "limit", "sortBy", "sortOrder"]);
  if (!query || typeof query !== "object" || Array.isArray(query) || Object.keys(query).some((key) => !allowed.has(key))) throw new AppError(400, "The list query contains unsupported fields.");
  const status = query.status === undefined ? "ACTIVE" : typeof query.status === "string" ? query.status.toUpperCase() : "";
  if (!["ACTIVE", "INACTIVE", "ALL"].includes(status)) throw new AppError(400, "Status must be ACTIVE, INACTIVE, or ALL.");
  const sortBy = query.sortBy ?? "name"; if (typeof sortBy !== "string" || !SORT_FIELDS.has(sortBy)) throw new AppError(400, "The requested sort field is not supported.");
  const sortOrder = query.sortOrder === undefined ? "asc" : typeof query.sortOrder === "string" ? query.sortOrder.toLowerCase() : "";
  if (!["asc", "desc"].includes(sortOrder)) throw new AppError(400, "Sort order must be asc or desc.");
  const integer = (value, field, fallback, max = Number.MAX_SAFE_INTEGER) => { if (value === undefined) return fallback; if (typeof value !== "string" || !/^\d+$/u.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < 1 || Number(value) > max) throw new AppError(400, `${field} must be between 1 and ${max}.`); return Number(value); };
  return { search: query.search === undefined ? null : cleanText(query.search, "Search", { max: 120 }), category: query.category === undefined ? null : cleanText(query.category, "Category", { max: 100 }), status, page: integer(query.page, "Page", 1), limit: integer(query.limit, "Limit", 20, 100), sortBy, sortOrder };
}
