import { Router } from "express";
import { requireAuthenticatedUser } from "../../../middleware/require-authenticated-user.js";
import { requireCsrfToken } from "../../../middleware/require-csrf-token.js";
import { requireFrontendOrigin } from "../../../middleware/require-frontend-origin.js";
import { requireWorkspaceContext } from "../../../middleware/require-workspace-context.js";
import { AppError } from "../../../utils/app-error.js";
import { isPersonalOwner } from "../../workspaces/services/workspace-scope.js";
import { createCertificateController } from "../controllers/certificate.controller.js";
import { createCertificateService } from "../services/certificate.service.js";

function requireCertificateWrite(req, _res, next) {
  if (!isPersonalOwner(req) && !["ORG_ADMIN", "OPERATIONS"].includes(req.organizationMembership?.role)) return next(new AppError(403, "You do not have permission to manage certificates.", "CERTIFICATE_WRITE_FORBIDDEN"));
  return next();
}

function requireCertificateArchive(req, _res, next) {
  if (!isPersonalOwner(req) && req.organizationMembership?.role !== "ORG_ADMIN") return next(new AppError(403, "Organization Admin access is required to archive certificates.", "ORG_ADMIN_REQUIRED"));
  return next();
}

export function createCertificateRouter({ config, userModel, organizationModel, membershipModel, certificateModel, professionalModel, workspaceContextService }) {
  const router = Router();
  const controller = createCertificateController(createCertificateService({ certificateModel, professionalModel }));
  router.use(
    requireAuthenticatedUser(userModel),
    requireFrontendOrigin(config.frontendUrl),
    requireCsrfToken(),
    requireWorkspaceContext({ membershipModel, organizationModel, workspaceContextService }),
  );
  router.get("/", controller.list);
  router.post("/", requireCertificateWrite, controller.create);
  router.get("/:certificateId", controller.get);
  router.patch("/:certificateId", requireCertificateWrite, controller.update);
  router.delete("/:certificateId", requireCertificateArchive, controller.archive);
  return router;
}
