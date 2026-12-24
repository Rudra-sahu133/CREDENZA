import { Router } from "express";
import { requireAuthenticatedUser } from "../../../middleware/require-authenticated-user.js";
import { requireSuperAdmin } from "../../../middleware/require-super-admin.js";
import { createPlatformAdminController } from "../controllers/platform-admin.controller.js";
import { createPlatformAdminService } from "../services/platform-admin.service.js";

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

  router.use(requireAuthenticatedUser(userModel), requireSuperAdmin(config), logSuperAdminAccess);
  router.get("/overview", controller.overview);
  router.get("/reports", controller.reports);
  router.get("/reports/acquisition", controller.acquisition);
  router.get("/organizations", controller.listOrganizations);
  router.get("/organizations/:organizationId", controller.getOrganization);
  router.get("/users", controller.listUsers);
  router.get("/users/:userId", controller.getUser);
  router.get("/activity", controller.activity);
  return router;
}
