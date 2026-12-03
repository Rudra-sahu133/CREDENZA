import { Router } from "express";
import { requireAuthenticatedUser } from "../../../middleware/require-authenticated-user.js";
import { requireFrontendOrigin } from "../../../middleware/require-frontend-origin.js";
import { requireOrganizationMembership } from "../../../middleware/require-organization-membership.js";
import { AppError } from "../../../utils/app-error.js";
import { createProfessionalController } from "../controllers/professional.controller.js";
import { createProfessionalService } from "../services/professional.service.js";

function requireProfessionalWrite(req, _res, next) {
  if (!["ORG_ADMIN", "OPERATIONS"].includes(req.organizationMembership?.role)) {
    return next(new AppError(403, "You do not have permission to manage professionals.", "PROFESSIONAL_WRITE_FORBIDDEN"));
  }
  return next();
}

function requireProfessionalArchive(req, _res, next) {
  if (req.organizationMembership?.role !== "ORG_ADMIN") {
    return next(new AppError(403, "Organization Admin access is required to archive professionals.", "ORG_ADMIN_REQUIRED"));
  }
  return next();
}

function requireProfessionalAdmin(req, _res, next) {
  if (req.organizationMembership?.role !== "ORG_ADMIN") {
    return next(new AppError(403, "Organization Admin access is required to restore professionals.", "ORG_ADMIN_REQUIRED"));
  }
  return next();
}

export function createProfessionalRouter({ config, userModel, organizationModel, membershipModel, professionalModel }) {
  const router = Router();
  const controller = createProfessionalController(createProfessionalService({ professionalModel }));

  router.use(
    requireAuthenticatedUser(userModel),
    requireFrontendOrigin(config.frontendUrl),
    requireOrganizationMembership({ membershipModel, organizationModel }),
  );
  router.get("/", controller.list);
  router.post("/", requireProfessionalWrite, controller.create);
  router.get("/:professionalId", controller.get);
  router.patch("/:professionalId", requireProfessionalWrite, controller.update);
  router.delete("/:professionalId", requireProfessionalArchive, controller.archive);
  router.post("/:professionalId/restore", requireProfessionalAdmin, controller.restore);
  return router;
}
