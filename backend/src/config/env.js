import dotenv from "dotenv";

dotenv.config();

const port = Number(process.env.PORT ?? 5000);
const mongoUri = process.env.MONGODB_URI?.trim();
const frontendUrlValue = process.env.FRONTEND_URL?.trim() || "http://localhost:3000";
const corsOriginValue = process.env.CORS_ORIGIN?.trim() || frontendUrlValue;
const configuredValue = (value) => {
  const trimmed = value?.trim() || "";
  return /^(your-|replace-with-)/i.test(trimmed) ? "" : trimmed;
};
const googleClientId = configuredValue(process.env.GOOGLE_CLIENT_ID);
const googleClientSecret = configuredValue(process.env.GOOGLE_CLIENT_SECRET);
const googleCallbackUrl = process.env.GOOGLE_CALLBACK_URL?.trim() || "http://localhost:5000/api/auth/google/callback";
const sessionSecret = configuredValue(process.env.SESSION_SECRET);
const sessionCookieSameSite = (process.env.SESSION_COOKIE_SAME_SITE?.trim() || "lax").toLowerCase();

const errors = [];
function parseOrigin(value, name) {
  try {
    const parsed = new URL(value);
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.origin !== value.replace(/\/$/, "")) {
      errors.push(`${name} must be an HTTP(S) origin without a path, query, or fragment.`);
    }
    return parsed.origin;
  } catch {
    errors.push(`${name} must be a valid HTTP(S) origin.`);
    return "";
  }
}

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  errors.push("PORT must be an integer between 1 and 65535.");
}
if (!mongoUri) {
  errors.push("MONGODB_URI is required. Set it in the backend .env file.");
} else {
  try {
    const parsed = new URL(mongoUri);
    if (!["mongodb:", "mongodb+srv:"].includes(parsed.protocol)) {
      errors.push("MONGODB_URI must use mongodb:// or mongodb+srv://.");
    }
  } catch {
    errors.push("MONGODB_URI must be a valid MongoDB connection URI.");
  }
}
const frontendOrigin = parseOrigin(frontendUrlValue, "FRONTEND_URL");
const corsOrigin = parseOrigin(corsOriginValue, "CORS_ORIGIN");
try {
  const callback = new URL(googleCallbackUrl);
  if (!["http:", "https:"].includes(callback.protocol)) {
    errors.push("GOOGLE_CALLBACK_URL must use HTTP or HTTPS.");
  }
} catch {
  errors.push("GOOGLE_CALLBACK_URL must be a valid absolute URL.");
}
if (sessionSecret && sessionSecret.length < 32) {
  errors.push("SESSION_SECRET must be at least 32 characters when provided.");
}
if (!["lax", "strict", "none"].includes(sessionCookieSameSite)) {
  errors.push("SESSION_COOKIE_SAME_SITE must be lax, strict, or none.");
}
if (sessionCookieSameSite === "none" && process.env.NODE_ENV !== "production") {
  errors.push("SESSION_COOKIE_SAME_SITE=none requires NODE_ENV=production and HTTPS.");
}
if (process.env.NODE_ENV === "production") {
  if (!frontendOrigin.startsWith("https://")) errors.push("FRONTEND_URL must use HTTPS in production.");
  if (!googleCallbackUrl.startsWith("https://")) errors.push("GOOGLE_CALLBACK_URL must use HTTPS in production.");
}
if (frontendOrigin && corsOrigin && frontendOrigin !== corsOrigin) {
  errors.push("CORS_ORIGIN must match FRONTEND_URL for credentialed browser requests.");
}
if (errors.length) {
  throw new Error(`Invalid environment configuration:\n- ${errors.join("\n- ")}`);
}

const missingOAuthConfiguration = [];
if (!googleClientId) missingOAuthConfiguration.push("GOOGLE_CLIENT_ID");
if (!googleClientSecret) missingOAuthConfiguration.push("GOOGLE_CLIENT_SECRET");
if (!googleCallbackUrl) missingOAuthConfiguration.push("GOOGLE_CALLBACK_URL");
if (!sessionSecret) missingOAuthConfiguration.push("SESSION_SECRET");

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV ?? "development",
  port,
  mongoUri,
  corsOrigin,
  frontendUrl: frontendOrigin,
  googleClientId,
  googleClientSecret,
  googleCallbackUrl,
  sessionSecret,
  sessionCookieSameSite,
  oauthConfigured: missingOAuthConfiguration.length === 0,
  missingOAuthConfiguration,
});
