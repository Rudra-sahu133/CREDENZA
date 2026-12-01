import mongoose from "mongoose";
import { env } from "./env.js";

export async function connectDatabase() {
  try {
    await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 5000 });
    console.info("MongoDB connected.");
  } catch (error) {
    console.error("MongoDB connection failed:", error.name || "UnknownError");
    throw error;
  }
}
