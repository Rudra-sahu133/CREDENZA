import { rateLimit } from "express-rate-limit";

const FIFTEEN_MINUTES = 15 * 60 * 1000;

function createLimiter(limit, windowMs, { skipSuccessfulRequests = false } = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests,
    ...(skipSuccessfulRequests ? { requestWasSuccessful: (_req, res) => res.statusCode >= 200 && res.statusCode < 300 } : {}),
    handler(_req, res) {
      return res.status(429).json({ error: "Too many requests. Please try again later.", code: "RATE_LIMITED" });
    },
  });
}

export function createApiRateLimiters({
  generalLimit = 300,
  oauthLimit = 60,
  writeFailureLimit,
  strictLimit,
  windowMs = FIFTEEN_MINUTES,
} = {}) {
  const mutationLimit = writeFailureLimit ?? strictLimit ?? 20;
  return {
    general: createLimiter(generalLimit, windowMs),
    oauthStart: createLimiter(oauthLimit, windowMs),
    oauthCallback: createLimiter(oauthLimit, windowMs),
    writeFailures: createLimiter(mutationLimit, windowMs, { skipSuccessfulRequests: true }),
  };
}
