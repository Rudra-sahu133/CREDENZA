import { AppError } from "../../../utils/app-error.js";

const OBJECT_ID = /^[a-f\d]{24}$/iu;

export function validateWorkspaceId(value) {
  if (typeof value !== "string" || !OBJECT_ID.test(value)) {
    throw new AppError(400, "A valid workspaceId is required.", "INVALID_WORKSPACE_ID");
  }
  return value;
}

export function validateWorkspaceSelectionBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError(400, "A JSON object is required.", "INVALID_REQUEST_BODY");
  }
  if (Object.keys(body).length !== 1 || !Object.hasOwn(body, "workspaceId")) {
    throw new AppError(400, "Only workspaceId may be provided.", "INVALID_REQUEST_BODY");
  }
  return { workspaceId: validateWorkspaceId(body.workspaceId) };
}

export function validateEmptyWorkspaceBody(body) {
  if (body === undefined) return;
  if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length !== 0) {
    throw new AppError(400, "This request does not accept a request body.", "INVALID_REQUEST_BODY");
  }
}
