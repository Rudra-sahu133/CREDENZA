import dotenv from "dotenv";

dotenv.config();

const port = Number(process.env.PORT ?? 5000);
const mongoUri = process.env.MONGODB_URI?.trim();
const corsOrigin = process.env.CORS_ORIGIN?.trim() || "http://localhost:3000";

const errors = [];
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
if (errors.length) {
  throw new Error(`Invalid environment configuration:\n- ${errors.join("\n- ")}`);
}

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV ?? "development",
  port,
  mongoUri,
  corsOrigin,
});
