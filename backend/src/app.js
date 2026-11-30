import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import { requestLogger } from "./utils/logger.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";

const app = express();

app.use(cors({ origin: env.corsOrigin }));
app.use(express.json());
app.use(requestLogger);

app.get("/api/health", (_req, res) => {
  res.status(200).json({ status: "ok", message: "CREDENZA backend is running" });
});

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
