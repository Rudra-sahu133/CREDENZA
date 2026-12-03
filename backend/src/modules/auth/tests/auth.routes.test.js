import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import session from "express-session";
import { createApp } from "../../../app.js";

const configured = {
  nodeEnv: "test",
  port: 0,
  mongoUri: "mongodb://127.0.0.1:27017/credenza-test",
  corsOrigin: "http://localhost:3000",
  frontendUrl: "http://localhost:3000",
  googleClientId: "test-client-id",
  googleClientSecret: "test-client-secret",
  googleCallbackUrl: "http://localhost:5000/api/auth/google/callback",
  sessionSecret: "test-session-secret-with-at-least-32-characters",
  sessionCookieSameSite: "lax",
  oauthConfigured: true,
  missingOAuthConfiguration: [],
};

async function withServer(app, callback) {
  const server = app.listen(0);
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    await callback(baseUrl);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

function cookieFrom(response) {
  const cookie = response.headers.getSetCookie()[0];
  assert.ok(cookie, "expected session Set-Cookie header");
  return cookie.split(";", 1)[0];
}

function fakeOAuthClient() {
  const oauth = {
    authOptions: null,
    codeVerifierUsed: null,
    async generateCodeVerifierAsync() {
      return { codeVerifier: "test-code-verifier", codeChallenge: "test-code-challenge" };
    },
    generateAuthUrl(options) {
      this.authOptions = options;
      return `https://accounts.google.com/o/oauth2/v2/auth?state=${options.state}&nonce=${options.nonce}`;
    },
    async getToken({ code, codeVerifier }) {
      assert.equal(code, "test-auth-code");
      this.codeVerifierUsed = codeVerifier;
      return { tokens: {
        id_token: "test-id-token",
        access_token: "test-access-token",
        refresh_token: "test-refresh-token",
      } };
    },
    async verifyIdToken({ idToken, audience }) {
      assert.equal(idToken, "test-id-token");
      assert.equal(audience, configured.googleClientId);
      return {
        getPayload: () => ({
          sub: "google-user-1",
          name: "Test Google User",
          email: "TEST@example.com",
          email_verified: true,
          picture: "https://example.com/profile.png",
          nonce: this.authOptions.nonce,
        }),
      };
    },
  };
  return oauth;
}

function fakeUserModel() {
  const user = {
    _id: "user-1",
    googleId: "google-user-1",
    name: "Test Google User",
    email: "test@example.com",
    picture: "https://example.com/profile.png",
    emailVerified: true,
  };
  return {
    user,
    async findOneAndUpdate(filter, update, options) {
      assert.deepEqual(filter, { googleId: "google-user-1" });
      assert.equal(update.$set.email, "test@example.com");
      assert.equal("access_token" in update.$set, false);
      assert.equal("refresh_token" in update.$set, false);
      assert.equal(options.upsert, true);
      return user;
    },
    async findById(id) { return id === "user-1" ? user : null; },
  };
}

test("health remains available and auth endpoints explain missing OAuth configuration", async () => {
  const app = createApp({
    config: { ...configured, oauthConfigured: false, missingOAuthConfiguration: ["GOOGLE_CLIENT_ID", "SESSION_SECRET"] },
  });

  await withServer(app, async (baseUrl) => {
    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    assert.equal((await health.json()).status, "ok");

    const unavailableRoutes = [
      ["GET", "/api/auth/google"],
      ["GET", "/api/auth/google/callback"],
      ["GET", "/api/auth/me"],
      ["POST", "/api/auth/logout"],
    ];
    for (const [method, path] of unavailableRoutes) {
      const response = await fetch(`${baseUrl}${path}`, { method });
      assert.equal(response.status, 503);
      assert.match((await response.json()).error, /GOOGLE_CLIENT_ID, SESSION_SECRET/);
    }
  });
});

test("unauthenticated /me returns 401 and CORS permits credentials from configured frontend", async () => {
  const app = createApp({ config: configured, sessionStore: new session.MemoryStore() });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/me`, { headers: { Origin: configured.frontendUrl } });
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("access-control-allow-origin"), configured.frontendUrl);
    assert.equal(response.headers.get("access-control-allow-credentials"), "true");
  });
});

test("OAuth state mismatch is rejected by callback", async () => {
  const oauthClient = fakeOAuthClient();
  const app = createApp({ config: configured, sessionStore: new session.MemoryStore(), oauthClient, userModel: fakeUserModel() });

  await withServer(app, async (baseUrl) => {
    const start = await fetch(`${baseUrl}/api/auth/google`, { redirect: "manual" });
    const cookie = cookieFrom(start);
    assert.equal(start.status, 302);
    assert.match(start.headers.get("set-cookie"), /HttpOnly/);
    assert.match(start.headers.get("set-cookie"), /SameSite=Lax/);
    assert.equal(new URL(start.headers.get("location")).host, "accounts.google.com");

    const callback = await fetch(`${baseUrl}/api/auth/google/callback?code=test-auth-code&state=wrong-state`, {
      headers: { Cookie: cookie },
    });
    assert.equal(callback.status, 400);
    assert.match((await callback.json()).error, /state is invalid or expired/);
  });
});

test("production session cookie uses the secure host-only configuration", async () => {
  const productionConfig = {
    ...configured,
    nodeEnv: "production",
    frontendUrl: "https://app.example.com",
    corsOrigin: "https://app.example.com",
    googleCallbackUrl: "https://api.example.com/api/auth/google/callback",
    sessionCookieSameSite: "none",
  };
  const app = createApp({ config: productionConfig, sessionStore: new session.MemoryStore(), oauthClient: fakeOAuthClient(), userModel: fakeUserModel() });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/google`, {
      headers: { "X-Forwarded-Proto": "https" },
      redirect: "manual",
    });
    const cookie = response.headers.get("set-cookie");
    assert.match(cookie, /^__Host-credenza\.sid=/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /Secure/);
    assert.match(cookie, /SameSite=None/);
  });
});

test("OAuth creates an account session, /me returns safe user data, and logout destroys it", async () => {
  const oauthClient = fakeOAuthClient();
  const userModel = fakeUserModel();
  const app = createApp({ config: configured, sessionStore: new session.MemoryStore(), oauthClient, userModel });

  await withServer(app, async (baseUrl) => {
    const start = await fetch(`${baseUrl}/api/auth/google`, { redirect: "manual" });
    const stateCookie = cookieFrom(start);
    const authOptions = oauthClient.authOptions;
    assert.equal(authOptions.code_challenge_method, "S256");
    assert.deepEqual(authOptions.scope, ["openid", "email", "profile"]);

    const callback = await fetch(
      `${baseUrl}/api/auth/google/callback?code=test-auth-code&state=${encodeURIComponent(authOptions.state)}`,
      { headers: { Cookie: stateCookie }, redirect: "manual" },
    );
    assert.equal(callback.status, 303);
    assert.equal(callback.headers.get("location"), `${configured.frontendUrl}/login`);
    assert.equal(oauthClient.codeVerifierUsed, "test-code-verifier");
    const authenticatedCookie = cookieFrom(callback);
    assert.notEqual(authenticatedCookie, stateCookie, "session ID must rotate after authentication");

    const me = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: authenticatedCookie } });
    assert.equal(me.status, 200);
    const payload = await me.json();
    assert.deepEqual(payload.user, {
      id: "user-1",
      name: "Test Google User",
      email: "test@example.com",
      picture: "https://example.com/profile.png",
      emailVerified: true,
    });
    assert.equal(JSON.stringify(payload).includes("google-user-1"), false);
    assert.equal(JSON.stringify(payload).includes("test-id-token"), false);
    assert.equal(JSON.stringify(payload).includes("test-access-token"), false);
    assert.equal(JSON.stringify(payload).includes("test-refresh-token"), false);

    const logout = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Cookie: authenticatedCookie, Origin: configured.frontendUrl },
    });
    assert.equal(logout.status, 204);

    const afterLogout = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: authenticatedCookie } });
    assert.equal(afterLogout.status, 401);

    const repeatedLogout = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Cookie: authenticatedCookie, Origin: configured.frontendUrl },
    });
    assert.equal(repeatedLogout.status, 204, "an expired session should still be clearable");
    assert.match(repeatedLogout.headers.get("set-cookie"), /Max-Age=0|Expires=/);
  });
});

test("logout succeeds and clears the cookie when no session exists", async () => {
  const app = createApp({ config: configured, sessionStore: new session.MemoryStore(), oauthClient: fakeOAuthClient(), userModel: fakeUserModel() });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Origin: configured.frontendUrl },
    });
    assert.equal(response.status, 204);
    assert.match(response.headers.get("set-cookie"), /credenza\.sid=/);
    assert.match(response.headers.get("set-cookie"), /Max-Age=0|Expires=/);
  });
});

test("logout rejects cross-origin requests", async () => {
  const app = createApp({ config: configured, sessionStore: new session.MemoryStore(), oauthClient: fakeOAuthClient(), userModel: fakeUserModel() });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/logout`, { method: "POST", headers: { Origin: "https://attacker.example" } });
    assert.equal(response.status, 403);
  });
});
