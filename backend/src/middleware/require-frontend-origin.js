import { AppError } from "../utils/app-error.js";

export function requireFrontendOrigin(frontendUrl) {
  return function frontendOrigin(req, _res, next) {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    if (req.get("origin") !== frontendUrl) return next(new AppError(403, "Request origin is not allowed.", "ORIGIN_NOT_ALLOWED"));
    return next();
  };
}
