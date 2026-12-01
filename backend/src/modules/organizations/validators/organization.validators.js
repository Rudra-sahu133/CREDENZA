import { AppError } from "../../../utils/app-error.js";

const ALLOWED_CREATE_FIELDS = new Set(["name", "industry"]);

export function normalizeOrganizationName(value) {
  if (typeof value !== "string") {
    throw new AppError(400, "Organization name is required.");
  }

  const name = value.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (!name) throw new AppError(400, "Organization name is required.");
  if (name.length > 120) throw new AppError(400, "Organization name must be 120 characters or fewer.");
  if (/[\u0000-\u001f\u007f]/u.test(name)) {
    throw new AppError(400, "Organization name contains unsupported characters.");
  }
  return name;
}

export function createOrganizationSlug(name) {
  const slug = name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");

  if (!slug || slug.length > 100) {
    throw new AppError(400, "Organization name must produce a valid slug of 100 characters or fewer.");
  }
  return slug;
}

export function validateCreateOrganizationBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError(400, "A JSON object is required.");
  }

  const unexpectedFields = Object.keys(body).filter((field) => !ALLOWED_CREATE_FIELDS.has(field));
  if (unexpectedFields.length) {
    throw new AppError(400, "Only organization name and industry may be provided.");
  }

  const name = normalizeOrganizationName(body.name);
  let industry = null;
  if (body.industry !== undefined && body.industry !== null) {
    if (typeof body.industry !== "string") throw new AppError(400, "Industry must be text.");
    industry = body.industry.normalize("NFKC").trim().replace(/\s+/g, " ") || null;
    if (industry && industry.length > 100) {
      throw new AppError(400, "Industry must be 100 characters or fewer.");
    }
  }

  return { name, slug: createOrganizationSlug(name), industry };
}
