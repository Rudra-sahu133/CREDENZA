import { Router } from "express";
import { requireAuthenticatedUser } from "../../../middleware/require-authenticated-user.js";
import { requireCsrfToken } from "../../../middleware/require-csrf-token.js";
import { requireOrganizationAdmin, requireOrganizationMembership } from "../../../middleware/require-organization-membership.js";
import { requireFrontendOrigin } from "../../../middleware/require-frontend-origin.js";
import { createMembershipController } from "../controllers/membership.controller.js";
import { createMembershipService } from "../services/membership.service.js";

export function createMembershipRouter({ config, userModel, organizationModel, membershipModel, workspaceContextService }) {
  const router = Router();
  const authenticated = requireAuthenticatedUser(userModel);
  const sameOrigin = requireFrontendOrigin(config.frontendUrl);
  const organizationMember = requireOrganizationMembership({ membershipModel, organizationModel, workspaceContextService });
  const controller = createMembershipController(createMembershipService({ membershipModel, organizationModel }));

  router.use(authenticated, sameOrigin, requireCsrfToken(), organizationMember);
  router.get("/", controller.list);
  router.patch("/:membershipId/role", requireOrganizationAdmin, controller.updateRole);
  router.patch("/:membershipId/status", requireOrganizationAdmin, controller.updateStatus);
  return router;
}
