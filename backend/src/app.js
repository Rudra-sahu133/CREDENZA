import express from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env.js";
import { requestLogger } from "./utils/logger.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { createAuthRouter } from "./modules/auth/routes/auth.routes.js";
import { configureSession } from "./modules/auth/services/session.service.js";
import User from "./modules/users/models/user.model.js";
import Organization from "./modules/organizations/models/organization.model.js";
import Membership from "./modules/memberships/models/membership.model.js";
import { createOrganizationRouter } from "./modules/organizations/routes/organization.routes.js";
import Invitation from "./modules/invitations/models/invitation.model.js";
import { createInvitationRouter } from "./modules/invitations/routes/invitation.routes.js";
import { createInvitationEmailService } from "./modules/invitations/services/invitation-email.service.js";
import { createMembershipRouter } from "./modules/memberships/routes/membership.routes.js";
import Professional from "./modules/professionals/models/professional.model.js";
import { createProfessionalRouter } from "./modules/professionals/routes/professional.routes.js";
import License from "./modules/licenses/models/license.model.js";
import { createLicenseRouter } from "./modules/licenses/routes/license.routes.js";
import { createApiRateLimiters } from "./middleware/api-rate-limit.js";
import { OAuth2Client } from "google-auth-library";

export function createApp({
  config = env,
  sessionStore,
  userModel = User,
  organizationModel = Organization,
  membershipModel = Membership,
  professionalModel = Professional,
  licenseModel = License,
  invitationModel = Invitation,
  invitationEmailService,
  oauthClient,
  rateLimitOptions,
} = {}) {
  const app = express();

  app.set("trust proxy", config.nodeEnv === "production" ? 1 : false);
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin, credentials: true }));
  app.use(express.json({ limit: "32kb" }));
  app.use(requestLogger);

  const rateLimiters = createApiRateLimiters(rateLimitOptions);
  app.use("/api", rateLimiters.general);
  app.get("/api/auth/google", rateLimiters.strict);
  app.get("/api/auth/google/callback", rateLimiters.strict);
  app.post("/api/invitations/accept", rateLimiters.strict);
  app.post("/api/organizations", rateLimiters.strict);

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

app.use("/api/organizations", createOrganizationRouter({ config, userModel, organizationModel, membershipModel }));
  app.use("/api/invitations", createInvitationRouter({
    config,
    userModel,
    organizationModel,
    membershipModel,
    invitationModel,
    emailService: invitationEmailService ?? createInvitationEmailService(config),
  }));
  app.use("/api/memberships", createMembershipRouter({ config, userModel, organizationModel, membershipModel }));
  app.use("/api/professionals", createProfessionalRouter({ config, userModel, organizationModel, membershipModel, professionalModel }));
  app.use("/api/licenses", createLicenseRouter({ config, userModel, organizationModel, membershipModel, licenseModel, professionalModel }));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

const app = createApp();

export default app;
