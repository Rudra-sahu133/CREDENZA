import test from "node:test";
import assert from "node:assert/strict";
import {
  consumeOAuthTransaction,
  createOAuthState,
  OAUTH_TRANSACTION_TTL_MS,
  storeOAuthTransaction,
} from "../services/oauth-state.service.js";
import { assertVerifiedGoogleIdentity, getSafePostAuthReturnTo, getSingleQueryString } from "../validators/oauth.validators.js";

test("OAuth state is high entropy, validated, and accepted only once", () => {
  const session = {};
  const state = createOAuthState();
  assert.ok(Buffer.from(state, "base64url").length >= 32);
  storeOAuthTransaction(session, { state, nonce: "nonce", codeVerifier: "verifier", now: 100 });

  assert.equal(consumeOAuthTransaction(session, "invalid", 101), null);
  assert.equal(session.oauthTransaction, undefined);

  storeOAuthTransaction(session, { state, nonce: "nonce", codeVerifier: "verifier", now: 100 });
  assert.deepEqual(consumeOAuthTransaction(session, state, 101), {
    state, nonce: "nonce", codeVerifier: "verifier", createdAt: 100,
  });
  assert.equal(consumeOAuthTransaction(session, state, 102), null);
});

test("expired OAuth state is rejected", () => {
  const session = {};
  const state = createOAuthState();
  storeOAuthTransaction(session, { state, nonce: "nonce", codeVerifier: "verifier", now: 100 });
  assert.equal(consumeOAuthTransaction(session, state, 100 + OAUTH_TRANSACTION_TTL_MS + 1), null);
});

test("OAuth callback inputs and Google identity claims are validated", () => {
  assert.throws(() => getSingleQueryString(["a", "b"], "code"), { status: 400 });
  assert.throws(() => assertVerifiedGoogleIdentity({ sub: "subject", email: "a@b.com", email_verified: true, nonce: "wrong", name: "A" }, "expected"), { status: 401 });
  const identity = assertVerifiedGoogleIdentity({
    sub: "subject",
    email: " USER@Example.com ",
    email_verified: true,
    nonce: "expected",
    name: "User",
    picture: "https://example.com/photo.png",
  }, "expected");
  assert.equal(identity.email, "user@example.com");
  assert.equal(identity.emailVerified, true);
});

test("post-authentication destination only permits a local invitation acceptance link", () => {
  assert.equal(getSafePostAuthReturnTo("/invitations/accept"), "/invitations/accept");
  assert.throws(() => getSafePostAuthReturnTo("https://attacker.example"), { status: 400 });
  assert.throws(() => getSafePostAuthReturnTo("/invitations/accept?token=raw-token"), { status: 400 });
  assert.throws(() => getSafePostAuthReturnTo("/login?next=https://attacker.example"), { status: 400 });
});
