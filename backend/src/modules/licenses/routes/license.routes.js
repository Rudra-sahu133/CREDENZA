import { Router } from "express";
import { requireAuthenticatedUser } from "../../../middleware/require-authenticated-user.js";
import { requireFrontendOrigin } from "../../../middleware/require-frontend-origin.js";
import { requireOrganizationMembership } from "../../../middleware/require-organization-membership.js";
import { AppError } from "../../../utils/app-error.js";
import { createLicenseController } from "../controllers/license.controller.js";
import { createLicenseService } from "../services/license.service.js";

function requireLicenseWrite(req, _res, next) {
  if (!["ORG_ADMIN", "OPERATIONS"].includes(req.organizationMembership?.role)) return next(new AppError(403, "You do not have permission to manage licenses.", "LICENSE_WRITE_FORBIDDEN"));
  return next();
}

function requireLicenseArchive(req, _res, next) {
  if (req.organizationMembership?.role !== "ORG_ADMIN") return next(new AppError(403, "Organization Admin access is required to archive licenses.", "ORG_ADMIN_REQUIRED"));
  return next();
}

export function createLicenseRouter({ config, userModel, organizationModel, membershipModel, licenseModel, professionalModel, now }) {
  const router = Router();
  const controller = createLicenseController(createLicenseService({ licenseModel, professionalModel, now }));
  router.use(
    requireAuthenticatedUser(userModel),
    requireFrontendOrigin(config.frontendUrl),
    requireOrganizationMembership({ membershipModel, organizationModel }),
  );
  router.get("/", controller.list);
  router.post("/", requireLicenseWrite, controller.create);
  router.get("/:licenseId", controller.get);
  router.patch("/:licenseId", requireLicenseWrite, controller.update);
  router.post("/:licenseId/renew", requireLicenseWrite, controller.renew);
  router.delete("/:licenseId", requireLicenseArchive, controller.archive);
  return router;
}
