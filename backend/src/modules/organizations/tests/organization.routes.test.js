import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../../../app.js";

const config = {
  nodeEnv: "test",
  mongoUri: "mongodb://127.0.0.1:27017/credenza-test",
  corsOrigin: "http://localhost:3000",
  frontendUrl: "http://localhost:3000",
  oauthConfigured: false,
  missingOAuthConfiguration: ["GOOGLE_CLIENT_ID"],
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

test("organization APIs reject unauthenticated reads and writes", async () => {
  const app = createApp({ config });
  await withServer(app, async (baseUrl) => {
    const current = await fetch(`${baseUrl}/api/organizations/current`);
    assert.equal(current.status, 401);
    assert.deepEqual(await current.json(), { error: "Authentication required" });

    const create = await fetch(`${baseUrl}/api/organizations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Northstar Health" }),
    });
    assert.equal(create.status, 401);
    assert.deepEqual(await create.json(), { error: "Authentication required" });
  });
});
