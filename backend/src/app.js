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
import Certificate from "./modules/certificates/models/certificate.model.js";
import { createCertificateRouter } from "./modules/certificates/routes/certificate.routes.js";
import Course from "./modules/courses/models/course.model.js";
import { createCourseRouter } from "./modules/courses/routes/course.routes.js";
import CourseAssignment from "./modules/course-assignments/models/course-assignment.model.js";
import { createCourseAssignmentRouter } from "./modules/course-assignments/routes/course-assignment.routes.js";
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
  certificateModel = Certificate,
  courseModel = Course,
  courseAssignmentModel = CourseAssignment,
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
  app.get("/api/auth/google", rateLimiters.oauthStart);
  app.get("/api/auth/google/callback", rateLimiters.oauthCallback);
  app.post("/api/invitations/accept", rateLimiters.writeFailures);
  app.post("/api/organizations", rateLimiters.writeFailures);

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
  app.use("/api/certificates", createCertificateRouter({ config, userModel, organizationModel, membershipModel, certificateModel, professionalModel }));
  app.use("/api/courses", createCourseRouter({ config, userModel, organizationModel, membershipModel, courseModel, assignmentModel: courseAssignmentModel }));
  app.use("/api/course-assignments", createCourseAssignmentRouter({ config, userModel, organizationModel, membershipModel, assignmentModel: courseAssignmentModel, courseModel, professionalModel }));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

const app = createApp();

export default app;
