import { rateLimit } from "express-rate-limit";

const FIFTEEN_MINUTES = 15 * 60 * 1000;

function createLimiter(limit, windowMs) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler(_req, res) {
      return res.status(429).json({ error: "Too many requests. Please try again later.", code: "RATE_LIMITED" });
    },
  });
}

export function createApiRateLimiters({ generalLimit = 300, strictLimit = 20, windowMs = FIFTEEN_MINUTES } = {}) {
  return {
    general: createLimiter(generalLimit, windowMs),
    strict: createLimiter(strictLimit, windowMs),
  };
}
