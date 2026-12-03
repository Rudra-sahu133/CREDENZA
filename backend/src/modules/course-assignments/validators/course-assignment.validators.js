import { AppError } from "../../../utils/app-error.js";

const CREATE = new Set(["courseId", "professionalId", "status", "assignedAt", "startDate", "completionDate", "creditsEarned", "notes"]);
const UPDATE = new Set(["status", "startDate", "completionDate", "creditsEarned", "notes"]);
const STATUSES = new Set(["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]);
const ID = /^[a-f\d]{24}$/iu;

function object(value) { if (!value || typeof value !== "object" || Array.isArray(value)) throw new AppError(400, "A JSON object is required."); }
function id(value, label) { if (typeof value !== "string" || !ID.test(value)) throw new AppError(400, `${label} is invalid.`); return value; }
function date(value, label, optional = false) {
  if (optional && (value === undefined || value === null || value === "")) return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) throw new AppError(400, `${label} must use YYYY-MM-DD.`);
  const [year, month, day] = value.split("-").map(Number); const result = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || year > 2200 || result.getUTCFullYear() !== year || result.getUTCMonth() !== month - 1 || result.getUTCDate() !== day) throw new AppError(400, `${label} is not a valid date.`);
  return result;
}
function text(value, label) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new AppError(400, `${label} must be text.`);
  const result = value.normalize("NFKC").trim().replace(/\s+/gu, " ");
  if (result.length > 1000 || /[\u0000-\u001f\u007f]/u.test(result)) throw new AppError(400, `${label} is invalid or too long.`);
  return result || null;
}
function credits(value) { if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 10000) throw new AppError(400, "Credits earned must be a non-negative number.", "INVALID_CREDITS"); return value; }
function status(value) { const result = typeof value === "string" ? value.toUpperCase() : ""; if (!STATUSES.has(result)) throw new AppError(400, "Assignment status is invalid.", "INVALID_ASSIGNMENT_STATUS"); return result; }

export function validateAssignmentId(value) { return id(value, "Assignment ID"); }
export function validateCreateAssignmentBody(body, now = new Date()) {
  object(body); if (Object.keys(body).some((key) => !CREATE.has(key))) throw new AppError(400, "The request contains unsupported assignment fields.");
  const result = { courseId: id(body.courseId, "Course ID"), professionalId: id(body.professionalId, "Professional ID"), status: body.status === undefined ? "NOT_STARTED" : status(body.status), assignedAt: body.assignedAt === undefined ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) : date(body.assignedAt, "Assignment date"), startDate: date(body.startDate, "Start date", true), completionDate: date(body.completionDate, "Completion date", true), creditsEarned: body.creditsEarned === undefined ? 0 : credits(body.creditsEarned), notes: text(body.notes, "Notes") };
  if (result.status === "CANCELLED") throw new AppError(400, "New assignments cannot start in the cancelled state.", "INVALID_ASSIGNMENT_STATUS");
  validateDates(result);
  if (result.status === "COMPLETED" && !result.completionDate) throw new AppError(400, "Completion date is required for completed assignments.", "COMPLETION_DATE_REQUIRED");
  if (result.status !== "COMPLETED" && result.completionDate) throw new AppError(400, "Completion date is only valid for a completed assignment.", "INVALID_COMPLETION_DATE");
  return result;
}
function validateDates(values) {
  if (values.startDate && values.startDate < values.assignedAt) throw new AppError(400, "Start date cannot be before the assignment date.", "INVALID_ASSIGNMENT_DATES");
  if (values.completionDate && values.completionDate < (values.startDate ?? values.assignedAt)) throw new AppError(400, "Completion date cannot be before the start or assignment date.", "INVALID_ASSIGNMENT_DATES");
}
export function validateUpdateAssignmentBody(body, current) {
  object(body); if (Object.keys(body).some((key) => !UPDATE.has(key))) throw new AppError(400, "The request contains unsupported assignment fields.");
  if (!Object.keys(body).length) throw new AppError(400, "At least one assignment field must be provided.");
  const result = {};
  if (Object.hasOwn(body, "status")) result.status = status(body.status);
  if (Object.hasOwn(body, "startDate")) result.startDate = date(body.startDate, "Start date", true);
  if (Object.hasOwn(body, "completionDate")) result.completionDate = date(body.completionDate, "Completion date", true);
  if (Object.hasOwn(body, "creditsEarned")) result.creditsEarned = credits(body.creditsEarned);
  if (Object.hasOwn(body, "notes")) result.notes = text(body.notes, "Notes");
  const nextStatus = result.status ?? current.status;
  if (current.status === "COMPLETED" && nextStatus !== "COMPLETED") throw new AppError(409, "Completed assignment history cannot be changed to another status.", "INVALID_STATUS_TRANSITION");
  if (current.status === "CANCELLED" && nextStatus !== "CANCELLED") throw new AppError(409, "Cancelled assignments cannot be reopened.", "INVALID_STATUS_TRANSITION");
  if (current.status === "NOT_STARTED" && !["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "CANCELLED"].includes(nextStatus)) throw new AppError(409, "Assignment status transition is not allowed.", "INVALID_STATUS_TRANSITION");
  if (current.status === "IN_PROGRESS" && !["IN_PROGRESS", "COMPLETED", "CANCELLED"].includes(nextStatus)) throw new AppError(409, "Assignment status transition is not allowed.", "INVALID_STATUS_TRANSITION");
  const merged = { assignedAt: current.assignedAt, startDate: Object.hasOwn(result, "startDate") ? result.startDate : current.startDate, completionDate: Object.hasOwn(result, "completionDate") ? result.completionDate : current.completionDate };
  if (nextStatus === "COMPLETED" && !merged.completionDate) throw new AppError(400, "Completion date is required for completed assignments.", "COMPLETION_DATE_REQUIRED");
  if (nextStatus !== "COMPLETED" && merged.completionDate) throw new AppError(400, "Completion date is only valid for a completed assignment.", "INVALID_COMPLETION_DATE");
  validateDates(merged);
  return result;
}
export function validateAssignmentListQuery(query = {}) {
  const allowed = new Set(["courseId", "professionalId", "status", "page", "limit", "sortBy", "sortOrder"]);
  if (!query || typeof query !== "object" || Array.isArray(query) || Object.keys(query).some((key) => !allowed.has(key))) throw new AppError(400, "The list query contains unsupported fields.");
  const statusFilter = query.status === undefined ? "OPEN" : typeof query.status === "string" ? query.status.toUpperCase() : "";
  if (!["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "OPEN", "ALL"].includes(statusFilter)) throw new AppError(400, "Assignment status filter is invalid.");
  const sortBy = query.sortBy ?? "assignedAt"; if (!new Set(["assignedAt", "startDate", "completionDate", "status", "createdAt"]).has(sortBy)) throw new AppError(400, "Assignment sort field is invalid.");
  const sortOrder = query.sortOrder === undefined ? "desc" : typeof query.sortOrder === "string" ? query.sortOrder.toLowerCase() : ""; if (!["asc", "desc"].includes(sortOrder)) throw new AppError(400, "Sort order must be asc or desc.");
  const integer = (value, label, fallback, max = Number.MAX_SAFE_INTEGER) => { if (value === undefined) return fallback; if (typeof value !== "string" || !/^\d+$/u.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < 1 || Number(value) > max) throw new AppError(400, `${label} must be between 1 and ${max}.`); return Number(value); };
  return { courseId: query.courseId === undefined ? null : id(query.courseId, "Course ID"), professionalId: query.professionalId === undefined ? null : id(query.professionalId, "Professional ID"), status: statusFilter, page: integer(query.page, "Page", 1), limit: integer(query.limit, "Limit", 20, 100), sortBy, sortOrder };
}
