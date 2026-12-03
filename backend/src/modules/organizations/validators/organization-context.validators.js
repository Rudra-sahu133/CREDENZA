import { AppError } from "../../../utils/app-error.js";

export function validateActiveOrganizationBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError(400, "An organization ID is required.");
  }
  if (Object.keys(body).some((key) => key !== "organizationId")) {
    throw new AppError(400, "Only organizationId may be provided.");
  }
  if (typeof body.organizationId !== "string" || !/^[a-f\d]{24}$/i.test(body.organizationId)) {
    throw new AppError(400, "A valid organization ID is required.");
  }
  return body.organizationId;
}
