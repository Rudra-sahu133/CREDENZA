import { Router } from "express";
import { requireAuthenticatedUser } from "../../../middleware/require-authenticated-user.js";
import { requireCsrfToken } from "../../../middleware/require-csrf-token.js";
import { requireFrontendOrigin } from "../../../middleware/require-frontend-origin.js";
import { AppError } from "../../../utils/app-error.js";
import { createWorkspaceController } from "../controllers/workspace.controller.js";
import { validateEmptyWorkspaceBody, validateWorkspaceSelectionBody } from "../validators/workspace.validators.js";

export function createWorkspaceRouter({ config, userModel, workspaceApiService }) {
  const router = Router();
  const requireUser = requireAuthenticatedUser(userModel);
  const sameOrigin = requireFrontendOrigin(config.frontendUrl);
  const csrf = requireCsrfToken();
  const controller = createWorkspaceController(workspaceApiService);

  router.get("/", requireUser, controller.list);
  router.get("/current", requireUser, controller.current);
  router.post("/personal/ensure", requireUser, sameOrigin, csrf, (req, _res, next) => {
    try {
      validateEmptyWorkspaceBody(req.body);
      return next();
    } catch (error) {
      return next(error instanceof AppError ? error : new AppError(400, "Workspace request body is invalid.", "INVALID_REQUEST_BODY"));
    }
  }, controller.ensurePersonal);
  router.post("/active", requireUser, sameOrigin, csrf, (req, _res, next) => {
    try {
      req.validatedWorkspace = validateWorkspaceSelectionBody(req.body);
      return next();
    } catch (error) {
      return next(error instanceof AppError ? error : new AppError(400, "Workspace selection is invalid.", "INVALID_REQUEST_BODY"));
    }
  }, controller.selectActive);

  return router;
}
