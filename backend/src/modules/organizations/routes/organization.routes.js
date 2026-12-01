import { Router } from "express";
import { requireAuthenticatedUser } from "../../../middleware/require-authenticated-user.js";
import { createOrganizationController } from "../controllers/organization.controller.js";
import { createOrganizationService } from "../services/organization.service.js";

export function createOrganizationRouter({ userModel, organizationModel, membershipModel }) {
  const router = Router();
  const requireUser = requireAuthenticatedUser(userModel);
  const controller = createOrganizationController(createOrganizationService({ organizationModel, membershipModel }));

  router.get("/current", requireUser, controller.getCurrent);
  router.post("/", requireUser, controller.create);

  return router;
}
