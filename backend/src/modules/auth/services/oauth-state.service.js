import { randomBytes, timingSafeEqual } from "node:crypto";

export const OAUTH_TRANSACTION_TTL_MS = 10 * 60 * 1000;

export function createOAuthState() {
  return randomBytes(32).toString("base64url");
}

export function storeOAuthTransaction(session, { state, nonce, codeVerifier, returnTo, now = Date.now() }) {
  session.oauthTransaction = { state, nonce, codeVerifier, ...(returnTo ? { returnTo } : {}), createdAt: now };
}

export function consumeOAuthTransaction(session, suppliedState, now = Date.now()) {
  const transaction = session?.oauthTransaction;
  if (session) delete session.oauthTransaction;

  if (
    !transaction ||
    typeof suppliedState !== "string" ||
    typeof transaction.state !== "string" ||
    !Number.isFinite(transaction.createdAt) ||
    now - transaction.createdAt > OAUTH_TRANSACTION_TTL_MS ||
    now < transaction.createdAt
  ) {
    return null;
  }

  const expected = Buffer.from(transaction.state);
  const actual = Buffer.from(suppliedState);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  return transaction;
}
