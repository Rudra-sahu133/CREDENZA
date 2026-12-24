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

const USER_ID = "507f1f77bcf86cd799439011";
const ORG_ID = "507f1f77bcf86cd799439012";

function fakeUserModel() {
  const user = {
    _id: USER_ID,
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
    async findOne(query) { return String(query?._id) === USER_ID ? user : null; },
    async findById(id) { return String(id) === USER_ID ? user : null; },
  };
}

function fakeWorkspaceModels({ organizations = [], memberships = [], workspaces = [] } = {}) {
  const same = (a, b) => a != null && b != null && String(a) === String(b);
  const workspaceRecords = [...workspaces];
  return {
    workspaceRecords,
    workspaceModel: {
      async findOne(query) {
        return workspaceRecords.find((w) => {
          if (query._id && !same(w._id, query._id)) return false;
          if (query.type && w.type !== query.type) return false;
          if (query.ownerUserId && !same(w.ownerUserId, query.ownerUserId)) return false;
          if (query.organizationId && !same(w.organizationId, query.organizationId)) return false;
          return true;
        }) ?? null;
      },
      async find(query) {
        if (!query?.$or) return workspaceRecords;
        return workspaceRecords.filter((w) => query.$or.some((part) => {
          if (part._id?.$in) return part._id.$in.some((id) => same(w._id, id));
          if (part.organizationId?.$in) return part.organizationId.$in.some((id) => same(w.organizationId, id));
          return false;
        }));
      },
      async create(doc) {
        const created = { ...doc };
        workspaceRecords.push(created);
        return created;
      },
      async updateOne(filter, update) {
        const found = workspaceRecords.find((w) => same(w._id, filter._id) && w.status === filter.status);
        if (!found) return { matchedCount: 0 };
        Object.assign(found, update.$set);
        return { matchedCount: 1 };
      },
    },
    organizationModel: {
      async findOne(query) {
        return organizations.find((org) => (!query._id || same(org._id, query._id)) && (!query.status || org.status === query.status)) ?? null;
      },
      async find(query) {
        return organizations.filter((org) => (!query._id?.$in || query._id.$in.some((id) => same(org._id, id))) && (!query.status || org.status === query.status));
      },
    },
    membershipModel: {
      async findOne(query) {
        return memberships.find((m) => (!query.user || same(m.user, query.user)) && (!query.organization || same(m.organization, query.organization)) && (!query.status || m.status === query.status)) ?? null;
      },
      async find(query) {
        return memberships.filter((m) => (!query.user || same(m.user, query.user)) && (!query.status || m.status === query.status));
      },
    },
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

test("OAuth creates an account session with Personal default Workspace, /me returns safe user data, and logout destroys it", async () => {
  const oauthClient = fakeOAuthClient();
  const userModel = fakeUserModel();
  const models = fakeWorkspaceModels({
    organizations: [{ _id: ORG_ID, name: "Org One", status: "ACTIVE" }],
    memberships: [{ user: USER_ID, organization: ORG_ID, role: "ORG_ADMIN", status: "ACTIVE" }],
  });
  const app = createApp({
    config: configured,
    sessionStore: new session.MemoryStore(),
    oauthClient,
    userModel,
    ...models,
  });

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
      id: USER_ID,
      name: "Test Google User",
      email: "test@example.com",
      picture: "https://example.com/profile.png",
      emailVerified: true,
      isSuperAdmin: false,
    });
    assert.equal(JSON.stringify(payload).includes("google-user-1"), false);
    assert.equal(JSON.stringify(payload).includes("test-id-token"), false);
    assert.equal(JSON.stringify(payload).includes("test-access-token"), false);
    assert.equal(JSON.stringify(payload).includes("test-refresh-token"), false);
    assert.equal(typeof payload.csrfToken, "string");
    assert.ok(payload.csrfToken.length >= 32);
    assert.equal(callback.headers.get("location").includes(payload.csrfToken), false);

    const currentWorkspace = await fetch(`${baseUrl}/api/workspaces/current`, { headers: { Cookie: authenticatedCookie } });
    assert.equal(currentWorkspace.status, 200);
    const workspacePayload = await currentWorkspace.json();
    assert.equal(workspacePayload.workspace.type, "PERSONAL");
    assert.equal(workspacePayload.contextRole, "PERSONAL_OWNER");

    const missingCsrf = await fetch(`${baseUrl}/api/workspaces/active`, {
      method: "POST",
      headers: { Cookie: authenticatedCookie, Origin: configured.frontendUrl, "Content-Type": "application/json" },
      body: JSON.stringify({ workspaceId: ORG_ID }),
    });
    assert.equal(missingCsrf.status, 403);
    assert.equal((await missingCsrf.json()).code, "CSRF_TOKEN_INVALID");

    const switched = await fetch(`${baseUrl}/api/workspaces/active`, {
      method: "POST",
      headers: {
        Cookie: authenticatedCookie,
        Origin: configured.frontendUrl,
        "X-CSRF-Token": payload.csrfToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ workspaceId: ORG_ID }),
    });
    assert.equal(switched.status, 200);
    assert.equal((await switched.json()).workspace.type, "ORGANIZATION");

    const logoutMissingCsrf = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Cookie: authenticatedCookie, Origin: configured.frontendUrl },
    });
    assert.equal(logoutMissingCsrf.status, 403);

    const logout = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Cookie: authenticatedCookie, Origin: configured.frontendUrl, "X-CSRF-Token": payload.csrfToken },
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

test("OAuth provisioning readiness failure does not create an authenticated or partial session", async () => {
  const oauthClient = fakeOAuthClient();
  const userModel = fakeUserModel();
  const models = fakeWorkspaceModels();
  const productionDisabledConfig = {
    ...configured,
    nodeEnv: "production",
    frontendUrl: "https://app.example.com",
    corsOrigin: "https://app.example.com",
    googleCallbackUrl: "https://api.example.com/api/auth/google/callback",
    sessionCookieSameSite: "none",
    workspaceProvisioningEnabled: false,
    workspaceIndexesReady: false,
  };
  const app = createApp({
    config: productionDisabledConfig,
    sessionStore: new session.MemoryStore(),
    oauthClient,
    userModel,
    ...models,
  });

  await withServer(app, async (baseUrl) => {
    const start = await fetch(`${baseUrl}/api/auth/google`, {
      headers: { "X-Forwarded-Proto": "https" },
      redirect: "manual",
    });
    const stateCookie = cookieFrom(start);
    const callback = await fetch(
      `${baseUrl}/api/auth/google/callback?code=test-auth-code&state=${encodeURIComponent(oauthClient.authOptions.state)}`,
      { headers: { Cookie: stateCookie, "X-Forwarded-Proto": "https" }, redirect: "manual" },
    );
    assert.equal(callback.status, 503);
    assert.equal((await callback.json()).code, "WORKSPACE_PROVISIONING_DISABLED");

    const me = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: stateCookie } });
    assert.equal(me.status, 401);
  });
});

test("OAuth session persistence failure during Workspace context save leaves session unauthenticated", async () => {
  const oauthClient = fakeOAuthClient();
  const userModel = fakeUserModel();
  const models = fakeWorkspaceModels();
  const store = new session.MemoryStore();
  let setCalls = 0;
  const originalSet = store.set.bind(store);
  store.set = (sid, sess, cb) => {
    setCalls += 1;
    if (setCalls >= 3) {
      cb(new Error("store unavailable"));
      return;
    }
    originalSet(sid, sess, cb);
  };
  const app = createApp({
    config: configured,
    sessionStore: store,
    oauthClient,
    userModel,
    ...models,
  });

  await withServer(app, async (baseUrl) => {
    const start = await fetch(`${baseUrl}/api/auth/google`, { redirect: "manual" });
    const stateCookie = cookieFrom(start);
    const callback = await fetch(
      `${baseUrl}/api/auth/google/callback?code=test-auth-code&state=${encodeURIComponent(oauthClient.authOptions.state)}`,
      { headers: { Cookie: stateCookie }, redirect: "manual" },
    );
    assert.equal(callback.status, 503);
    assert.equal((await callback.json()).code, "WORKSPACE_SESSION_SAVE_FAILED");

    const me = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: stateCookie } });
    assert.equal(me.status, 401);
  });
});

test("logout rejects cross-origin requests", async () => {
  const app = createApp({ config: configured, sessionStore: new session.MemoryStore(), oauthClient: fakeOAuthClient(), userModel: fakeUserModel() });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/logout`, { method: "POST", headers: { Origin: "https://attacker.example" } });
    assert.equal(response.status, 403);
  });
});

test("/api/auth/me exposes and consumes justRegistered once only for newly created users", async () => {
  for (const updatedExisting of [false, true]) {
    const oauthClient = fakeOAuthClient();
    const baseUserModel = fakeUserModel();
    const userModel = {
      ...baseUserModel,
      async findOneAndUpdate() {
        return { value: baseUserModel.user, lastErrorObject: { updatedExisting } };
      },
    };
    const app = createApp({
      config: configured,
      sessionStore: new session.MemoryStore(),
      oauthClient,
      userModel,
      ...fakeWorkspaceModels(),
    });

    await withServer(app, async (baseUrl) => {
      const start = await fetch(`${baseUrl}/api/auth/google`, { redirect: "manual" });
      const stateCookie = cookieFrom(start);
      const callback = await fetch(
        `${baseUrl}/api/auth/google/callback?code=test-auth-code&state=${encodeURIComponent(oauthClient.authOptions.state)}`,
        { headers: { Cookie: stateCookie }, redirect: "manual" },
      );
      assert.equal(callback.status, 303);
      const authCookie = cookieFrom(callback);

      const firstMe = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: authCookie } });
      assert.equal(firstMe.status, 200);
      const firstPayload = await firstMe.json();
      assert.equal(firstPayload.justRegistered, !updatedExisting);
      assert.equal(firstPayload.justLoggedIn, updatedExisting);

      const secondMe = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: authCookie } });
      assert.equal(secondMe.status, 200);
      const secondPayload = await secondMe.json();
      assert.equal(secondPayload.justRegistered, false);
      assert.equal(secondPayload.justLoggedIn, false);
    });
  }
});
