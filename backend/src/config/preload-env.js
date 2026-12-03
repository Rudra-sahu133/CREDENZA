const safeTestDefaults = {
  NODE_ENV: "test",
  PORT: "5000",
  MONGODB_URI: "mongodb://127.0.0.1:27017/credenza_test",
  FRONTEND_URL: "http://localhost:3000",
  CORS_ORIGIN: "http://localhost:3000",
  GOOGLE_CALLBACK_URL: "http://localhost:5000/api/auth/google/callback",
  SESSION_SECRET: "test-only-session-secret-at-least-32-characters-long",
  SESSION_COOKIE_SAME_SITE: "lax",
};

for (const [key, value] of Object.entries(safeTestDefaults)) {
  if (process.env[key] === undefined) process.env[key] = value;
}
