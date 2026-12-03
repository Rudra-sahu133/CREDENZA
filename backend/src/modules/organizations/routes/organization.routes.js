import { Router } from "express";
import { requireAuthenticatedUser } from "../../../middleware/require-authenticated-user.js";
import { requireFrontendOrigin } from "../../../middleware/require-frontend-origin.js";
import { createOrganizationController } from "../controllers/organization.controller.js";
import { createOrganizationService } from "../services/organization.service.js";

export function createOrganizationRouter({ config, userModel, organizationModel, membershipModel }) {
  const router = Router();
  const requireUser = requireAuthenticatedUser(userModel);
  const sameOrigin = requireFrontendOrigin(config.frontendUrl);
  const controller = createOrganizationController(createOrganizationService({ organizationModel, membershipModel }));

  router.get("/available", requireUser, controller.listAvailable);
  router.post("/active", requireUser, sameOrigin, controller.selectActive);
  router.get("/current", requireUser, controller.getCurrent);
  router.post("/", requireUser, sameOrigin, controller.create);

  return router;
}
