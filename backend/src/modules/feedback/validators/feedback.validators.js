import { AppError } from "../../../utils/app-error.js";

const ALLOWED_CREATE_FIELDS = new Set(["rating", "category", "comments"]);
const CATEGORY_MAP = new Map([
  ["GENERAL", "GENERAL"],
  ["BUG", "BUG"],
  ["FEATURE_REQUEST", "FEATURE_REQUEST"],
  ["FEATURE REQUEST", "FEATURE_REQUEST"],
  ["UI_UX", "UI_UX"],
  ["UI/UX", "UI_UX"],
]);

export function validateCreateFeedbackBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError(400, "Feedback payload must be a JSON object.", "INVALID_REQUEST_BODY");
  }

  for (const key of Object.keys(body)) {
    if (!ALLOWED_CREATE_FIELDS.has(key)) {
      throw new AppError(400, `Unsupported feedback field: ${key}.`, "INVALID_REQUEST_BODY");
    }
  }

  if (!Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5) {
    throw new AppError(400, "Rating must be a whole number between 1 and 5.", "INVALID_FEEDBACK_RATING");
  }

  const rawCategory = typeof body.category === "string" ? body.category.trim().toUpperCase() : "";
  const category = CATEGORY_MAP.get(rawCategory);
  if (!category) {
    throw new AppError(400, "Category must be General, Bug, Feature Request, or UI/UX.", "INVALID_FEEDBACK_CATEGORY");
  }

  let comments = null;
  if (body.comments !== undefined && body.comments !== null) {
    if (typeof body.comments !== "string") {
      throw new AppError(400, "Comments must be a string.", "INVALID_FEEDBACK_COMMENTS");
    }
    const trimmed = body.comments.trim();
    if (trimmed.length > 1000) {
      throw new AppError(400, "Comments must be 1000 characters or fewer.", "INVALID_FEEDBACK_COMMENTS");
    }
    comments = trimmed || null;
  }

  return {
    rating: body.rating,
    category,
    comments,
  };
}

export function validateFeedbackListQuery(query = {}) {
  const pageRaw = query.page === undefined || query.page === "" ? 1 : Number(query.page);
  if (!Number.isInteger(pageRaw) || pageRaw < 1 || pageRaw > 10_000) {
    throw new AppError(400, "page must be an integer between 1 and 10000.", "INVALID_QUERY");
  }

  const limitRaw = query.limit === undefined || query.limit === "" ? 20 : Number(query.limit);
  if (!Number.isInteger(limitRaw) || limitRaw < 1 || limitRaw > 100) {
    throw new AppError(400, "limit must be an integer between 1 and 100.", "INVALID_QUERY");
  }

  const rawCategory = typeof query.category === "string" ? query.category.trim().toUpperCase() : "ALL";
  const category = rawCategory === "ALL" ? "ALL" : CATEGORY_MAP.get(rawCategory);
  if (!category) {
    throw new AppError(400, "Category filter is invalid.", "INVALID_QUERY");
  }

  let rating = null;
  if (query.rating !== undefined && query.rating !== "" && String(query.rating).toUpperCase() !== "ALL") {
    const parsedRating = Number(query.rating);
    if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      throw new AppError(400, "Rating filter must be between 1 and 5.", "INVALID_QUERY");
    }
    rating = parsedRating;
  }

  return {
    page: pageRaw,
    limit: limitRaw,
    category,
    rating,
  };
}
