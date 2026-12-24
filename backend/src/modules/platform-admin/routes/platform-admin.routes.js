import { Router } from "express";
import { requireAuthenticatedUser } from "../../../middleware/require-authenticated-user.js";
import { requireSuperAdmin } from "../../../middleware/require-super-admin.js";
import { createPlatformAdminController } from "../controllers/platform-admin.controller.js";
import { createPlatformAdminService } from "../services/platform-admin.service.js";
import { createFeedbackService } from "../../feedback/services/feedback.service.js";
import { validateFeedbackListQuery } from "../../feedback/validators/feedback.validators.js";

function logSuperAdminAccess(req, _res, next) {
  console.info(JSON.stringify({
    event: "SUPER_ADMIN_ACCESS",
    actorId: String(req.authenticatedUser._id ?? req.authenticatedUser.id),
    method: req.method,
    path: `${req.baseUrl}${req.path}`,
    timestamp: new Date().toISOString(),
  }));
  return next();
}

export function createPlatformAdminRouter({
  config,
  userModel,
  organizationModel,
  membershipModel,
  workspaceModel,
  invitationModel,
  professionalModel,
  licenseModel,
  certificateModel,
  courseModel,
  courseAssignmentModel,
  feedbackModel,
}) {
  const router = Router();
  const controller = createPlatformAdminController(createPlatformAdminService({
    userModel,
    organizationModel,
    membershipModel,
    workspaceModel,
    invitationModel,
    professionalModel,
    licenseModel,
    certificateModel,
    courseModel,
    courseAssignmentModel,
  }));
  const feedbackService = feedbackModel ? createFeedbackService({ feedbackModel, organizationModel }) : null;

  router.use(requireAuthenticatedUser(userModel), requireSuperAdmin(config), logSuperAdminAccess);
  router.get("/overview", controller.overview);
  router.get("/reports", controller.reports);
  router.get("/reports/acquisition", controller.acquisition);
  router.get("/feedback", async (req, res, next) => {
    try {
      if (!feedbackService) return res.status(200).json({ feedback: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });
      return res.status(200).json(await feedbackService.listFeedback(validateFeedbackListQuery(req.query)));
    } catch (error) {
      return next(error);
    }
  });
  router.get("/organizations", controller.listOrganizations);
  router.get("/organizations/:organizationId", controller.getOrganization);
  router.get("/users", controller.listUsers);
  router.get("/users/:userId", controller.getUser);
  router.get("/activity", controller.activity);
  return router;
}
