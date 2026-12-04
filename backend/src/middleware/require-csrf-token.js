import { randomBytes, timingSafeEqual } from "node:crypto";
import { AppError } from "../utils/app-error.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const MAX_TOKEN_LENGTH = 256;

export function createCsrfToken() {
  return randomBytes(32).toString("base64url");
}

export function tokensMatch(expected, actual) {
  if (typeof expected !== "string" || typeof actual !== "string") return false;
  if (!expected || !actual || expected.length > MAX_TOKEN_LENGTH || actual.length > MAX_TOKEN_LENGTH) {
    return false;
  }
  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(actual, "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;
  return timingSafeEqual(expectedBuf, actualBuf);
}

export function requireCsrfToken({ allowUnauthenticated = false } = {}) {
  return function csrfGuard(req, _res, next) {
    if (SAFE_METHODS.has(req.method)) return next();

    if (allowUnauthenticated && !req.session?.userId) {
      return next();
    }

    const sessionToken = req.session?.csrfToken;
    const headerToken = req.get("x-csrf-token");
    if (!tokensMatch(sessionToken, headerToken)) {
      return next(new AppError(403, "CSRF token is missing or invalid.", "CSRF_TOKEN_INVALID"));
    }

    return next();
  };
}
