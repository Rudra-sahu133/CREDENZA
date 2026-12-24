import { randomBytes } from "node:crypto";
import { AppError } from "../../../utils/app-error.js";
import { createCsrfToken } from "../../../middleware/require-csrf-token.js";
import { isSuperAdminUser } from "../../../middleware/require-super-admin.js";
import { saveWorkspaceContext } from "../../workspaces/services/workspace-context.service.js";
import { createGoogleAuthService } from "../services/google-auth.service.js";
import {
  consumeOAuthTransaction,
  createOAuthState,
  storeOAuthTransaction,
} from "../services/oauth-state.service.js";
import { assertVerifiedGoogleIdentity, getSafePostAuthReturnTo, getSingleQueryString } from "../validators/oauth.validators.js";

function saveSession(session) {
  return new Promise((resolve, reject) => {
    session.save((error) => error ? reject(error) : resolve());
  });
}

function regenerateSession(session) {
  return new Promise((resolve, reject) => {
    session.regenerate((error) => error ? reject(error) : resolve());
  });
}

export function createAuthController({ config, oauthClient, userModel, workspaceContextService }) {
  const googleAuth = createGoogleAuthService(userModel);

  return {
    async startGoogle(req, res, next) {
      try {
        const { codeVerifier, codeChallenge } = await oauthClient.generateCodeVerifierAsync();
        const returnTo = getSafePostAuthReturnTo(req.query.returnTo);
        const state = createOAuthState();
        const nonce = randomBytes(32).toString("base64url");
        storeOAuthTransaction(req.session, { state, nonce, codeVerifier, returnTo });
        await saveSession(req.session);

        const authorizationUrl = oauthClient.generateAuthUrl({
          scope: ["openid", "email", "profile"],
          access_type: "online",
          prompt: "select_account",
          response_type: "code",
          state,
          nonce,
          code_challenge: codeChallenge,
          code_challenge_method: "S256",
        });
        return res.redirect(302, authorizationUrl);
      } catch (error) {
        return next(error instanceof AppError ? error : new AppError(502, "Google sign-in could not be started. Please try again."));
      }
    },

    async googleCallback(req, res, next) {
      try {
        const state = getSingleQueryString(req.query.state, "state");
        const transaction = consumeOAuthTransaction(req.session, state);
        if (!transaction) throw new AppError(400, "Google sign-in state is invalid or expired. Start sign-in again.");
        await saveSession(req.session);

        const providerError = getSingleQueryString(req.query.error, "error", { required: false, maxLength: 128 });
        if (providerError) return res.redirect(303, `${config.frontendUrl}/login`);

        const code = getSingleQueryString(req.query.code, "code");
        const { tokens } = await oauthClient.getToken({ code, codeVerifier: transaction.codeVerifier });
        if (typeof tokens?.id_token !== "string") {
          throw new AppError(401, "Google did not return a valid identity token.");
        }

        const ticket = await oauthClient.verifyIdToken({
          idToken: tokens.id_token,
          audience: config.googleClientId,
        });
        const identity = assertVerifiedGoogleIdentity(ticket.getPayload(), transaction.nonce);
        const { user, isNewUser } = await googleAuth.findOrCreateUser(identity);
        const userId = String(user._id ?? user.id);

        const personalContext = workspaceContextService
          ? await workspaceContextService.ensurePersonalWorkspace(userId)
          : null;

        // Replace the pre-authentication session ID before marking the session authenticated.
        await regenerateSession(req.session);
        req.session.userId = userId;
        req.session.csrfToken = createCsrfToken();
        if (isNewUser) {
          req.session.justRegistered = true;
        } else {
          req.session.justLoggedIn = true;
        }
        if (personalContext) {
          try {
            await saveWorkspaceContext(req.session, personalContext);
          } catch (error) {
            delete req.session.userId;
            delete req.session.csrfToken;
            delete req.session.justRegistered;
            delete req.session.justLoggedIn;
            throw error;
          }
        } else {
          await saveSession(req.session);
        }

        return res.redirect(303, transaction.returnTo ? `${config.frontendUrl}${transaction.returnTo}` : `${config.frontendUrl}/login`);
      } catch (error) {
        return next(error instanceof AppError ? error : new AppError(502, "Google sign-in could not be completed. Please try again."));
      }
    },

    async me(req, res, next) {
      try {
        const user = req.authenticatedUser;
        let justRegistered = false;
        let justLoggedIn = false;
        let shouldSaveSession = false;
        if (req.session && typeof req.session.csrfToken !== "string") {
          req.session.csrfToken = createCsrfToken();
          shouldSaveSession = true;
        }
        if (req.session?.justRegistered === true) {
          justRegistered = true;
          delete req.session.justRegistered;
          shouldSaveSession = true;
        }
        if (req.session?.justLoggedIn === true) {
          justLoggedIn = true;
          delete req.session.justLoggedIn;
          shouldSaveSession = true;
        }
        if (shouldSaveSession && typeof req.session?.save === "function") {
          await saveSession(req.session);
        }
        res.set("Cache-Control", "no-store");
        return res.status(200).json({
          user: {
            id: String(user._id ?? user.id),
            name: user.name,
            email: user.email,
            picture: user.picture ?? null,
            emailVerified: user.emailVerified,
            isSuperAdmin: isSuperAdminUser(user, config),
          },
          csrfToken: req.session?.csrfToken ?? null,
          justRegistered,
          justLoggedIn,
        });
      } catch (error) {
        return next(error);
      }
    },

    async logout(req, res, next) {
      try {
        await new Promise((resolve, reject) => {
          req.session.destroy((error) => error ? reject(error) : resolve());
        });
        res.clearCookie(config.nodeEnv === "production" ? "__Host-credenza.sid" : "credenza.sid", {
          httpOnly: true,
          secure: config.nodeEnv === "production",
          sameSite: config.sessionCookieSameSite,
          path: "/",
        });
        return res.status(204).end();
      } catch (error) {
        return next(error);
      }
    },
  };
}
