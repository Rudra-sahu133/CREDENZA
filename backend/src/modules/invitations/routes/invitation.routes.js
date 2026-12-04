import { Router } from "express";
import { requireAuthenticatedUser } from "../../../middleware/require-authenticated-user.js";
import { requireCsrfToken } from "../../../middleware/require-csrf-token.js";
import { requireOrganizationAdmin, requireOrganizationMembership } from "../../../middleware/require-organization-membership.js";
import { requireFrontendOrigin } from "../../../middleware/require-frontend-origin.js";
import { createInvitationController } from "../controllers/invitation.controller.js";
import { createInvitationService } from "../services/invitation.service.js";

export function createInvitationRouter({ config, userModel, organizationModel, membershipModel, invitationModel, emailService, workspaceContextService }) {
  const router = Router();
  const authenticated = requireAuthenticatedUser(userModel);
  const sameOrigin = requireFrontendOrigin(config.frontendUrl);
  const csrf = requireCsrfToken();
  const controller = createInvitationController(createInvitationService({
    invitationModel, membershipModel, userModel, organizationModel, emailService, frontendUrl: config.frontendUrl,
  }));

  router.post("/accept", authenticated, sameOrigin, csrf, controller.accept);
  router.get("/inbox", authenticated, controller.listInbox);
  router.post("/inbox/:invitationId/accept", authenticated, sameOrigin, csrf, controller.acceptInbox);
  router.post("/inbox/:invitationId/reject", authenticated, sameOrigin, csrf, controller.rejectInbox);
  router.use(authenticated, sameOrigin, csrf, requireOrganizationMembership({ membershipModel, organizationModel, workspaceContextService }), requireOrganizationAdmin);
  router.post("/", controller.create);
  router.get("/", controller.list);
  router.post("/:invitationId/resend", controller.resend);
  router.post("/:invitationId/revoke", controller.revoke);
  return router;
}
