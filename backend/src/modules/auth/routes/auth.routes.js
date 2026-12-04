import { Router } from "express";
import { requireAuthenticatedUser } from "../../../middleware/require-authenticated-user.js";
import { requireCsrfToken } from "../../../middleware/require-csrf-token.js";
import { AppError } from "../../../utils/app-error.js";
import { createAuthController } from "../controllers/auth.controller.js";

export function createAuthRouter({ config, oauthClient, userModel, workspaceContextService }) {
  const router = Router();

  if (!config.oauthConfigured) {
    const unavailable = (_req, _res, next) => {
      const missing = (config.missingOAuthConfiguration ?? []).join(", ");
      next(new AppError(503, `Google authentication is not configured. Missing: ${missing || "OAuth settings"}.`));
    };
    router.get("/google", unavailable);
    router.get("/google/callback", unavailable);
    router.get("/me", unavailable);
    router.post("/logout", unavailable);
    return router;
  }

  const controller = createAuthController({ config, oauthClient, userModel, workspaceContextService });
  const requireUser = requireAuthenticatedUser(userModel);

  router.get("/google", controller.startGoogle);
  router.get("/google/callback", controller.googleCallback);
  router.get("/me", requireUser, controller.me);
  router.post("/logout", (req, _res, next) => {
    if (req.get("origin") !== config.frontendUrl) {
      return next(new AppError(403, "Request origin is not allowed."));
    }
    return next();
  }, requireCsrfToken({ allowUnauthenticated: true }), controller.logout);

  return router;
}
