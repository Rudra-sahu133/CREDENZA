import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import { requestLogger } from "./utils/logger.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { createAuthRouter } from "./modules/auth/routes/auth.routes.js";
import { configureSession } from "./modules/auth/services/session.service.js";
import User from "./modules/users/models/user.model.js";
import Organization from "./modules/organizations/models/organization.model.js";
import Membership from "./modules/memberships/models/membership.model.js";
import { createOrganizationRouter } from "./modules/organizations/routes/organization.routes.js";
import { OAuth2Client } from "google-auth-library";

export function createApp({
  config = env,
  sessionStore,
  userModel = User,
  organizationModel = Organization,
  membershipModel = Membership,
  oauthClient,
} = {}) {
  const app = express();

  app.set("trust proxy", config.nodeEnv === "production" ? 1 : false);
  app.use(cors({ origin: config.corsOrigin, credentials: true }));
  app.use(express.json({ limit: "32kb" }));
  app.use(requestLogger);

  app.get("/api/health", (_req, res) => {
    res.status(200).json({ status: "ok", message: "CREDENZA backend is running" });
  });

  if (config.oauthConfigured) {
    const client = oauthClient ?? new OAuth2Client({
      clientId: config.googleClientId,
      clientSecret: config.googleClientSecret,
      redirectUri: config.googleCallbackUrl,
    });
    app.use(configureSession(config, sessionStore));
    app.use("/api/auth", createAuthRouter({ config, oauthClient: client, userModel }));
  } else {
    app.use("/api/auth", createAuthRouter({ config, oauthClient, userModel }));
  }

  app.use("/api/organizations", createOrganizationRouter({ userModel, organizationModel, membershipModel }));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

const app = createApp();

export default app;
