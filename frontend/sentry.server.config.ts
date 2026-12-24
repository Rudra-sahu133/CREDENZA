// This file configures the initialization of Sentry on the server.
// The config you add here will be used whenever the server handles a request.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

const SENSITIVE_HEADERS = new Set([
  "authorization",
  "cookie",
  "set-cookie",
  "x-csrf-token",
  "x-api-key",
]);

Sentry.init({
  dsn: "https://794e631f70d833875b677cf6ea9c6f8d@o4512646738345984.ingest.de.sentry.io/4512651842682960",

  // Sample 100% in development, 10% in production for performance tracing.
  tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1.0,

  dataCollection: {
    userInfo: false,
    httpBodies: [],
  },

  beforeSend(event) {
    delete event.user;
    if (event.request) {
      delete event.request.cookies;
      delete event.request.data;
      delete event.request.query_string;
      if (event.request.headers) {
        for (const key of Object.keys(event.request.headers)) {
          if (SENSITIVE_HEADERS.has(key.toLowerCase())) {
            delete event.request.headers[key];
          }
        }
      }
    }
    return event;
  },
});
