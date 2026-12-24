import { Router } from "express";
import { requireAuthenticatedUser } from "../../../middleware/require-authenticated-user.js";
import { requireCsrfToken } from "../../../middleware/require-csrf-token.js";
import { requireFrontendOrigin } from "../../../middleware/require-frontend-origin.js";
import { requireWorkspaceContext } from "../../../middleware/require-workspace-context.js";
import { createFeedbackController } from "../controllers/feedback.controller.js";
import { createFeedbackService } from "../services/feedback.service.js";

export function createFeedbackRouter({
  config,
  userModel,
  organizationModel,
  membershipModel,
  workspaceContextService,
  feedbackModel,
}) {
  const router = Router();
  const service = createFeedbackService({ feedbackModel, organizationModel });
  const controller = createFeedbackController(service);

  router.post(
    "/",
    requireAuthenticatedUser(userModel),
    requireWorkspaceContext({ membershipModel, organizationModel, workspaceContextService }),
    requireFrontendOrigin(config.frontendUrl),
    requireCsrfToken(),
    controller.create,
  );

  return router;
}
