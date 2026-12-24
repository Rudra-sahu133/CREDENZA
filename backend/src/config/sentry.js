import "dotenv/config";
import * as Sentry from "@sentry/node";

const SENSITIVE_HEADERS = new Set([
  "authorization",
  "cookie",
  "set-cookie",
  "x-csrf-token",
  "x-api-key",
]);

const SENSITIVE_KEYS = /(password|token|secret|cookie|authorization|email|csrf)/i;

const dsn = process.env.SENTRY_DSN?.trim() || "";
const sentryEnabled = Boolean(dsn) && process.env.NODE_ENV !== "test";

function redactObject(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) return record;
  const cleaned = {};
  for (const [key, value] of Object.entries(record)) {
    cleaned[key] = SENSITIVE_KEYS.test(key) ? "[Filtered]" : value;
  }
  return cleaned;
}

export function scrubSentryEvent(event) {
  if (!event || typeof event !== "object") return event;
  delete event.user;

  if (event.request && typeof event.request === "object") {
    delete event.request.cookies;
    delete event.request.data;
    delete event.request.query_string;

    if (event.request.headers && typeof event.request.headers === "object") {
      for (const key of Object.keys(event.request.headers)) {
        if (SENSITIVE_HEADERS.has(key.toLowerCase())) {
          delete event.request.headers[key];
        }
      }
    }
  }

  if (event.extra && typeof event.extra === "object") {
    event.extra = redactObject(event.extra);
  }

  return event;
}

export function isSentryEnabled() {
  return sentryEnabled;
}

if (sentryEnabled) {
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT?.trim() || process.env.NODE_ENV || "development",
    tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1.0,
    dataCollection: {
      userInfo: false,
      httpBodies: [],
    },
    beforeSend(event) {
      return scrubSentryEvent(event);
    },
  });
}

export { Sentry };
