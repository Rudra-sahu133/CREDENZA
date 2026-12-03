import test from "node:test";
import assert from "node:assert/strict";
import { requireFrontendOrigin } from "../../../middleware/require-frontend-origin.js";

test("state-changing organization requests require the configured frontend Origin", async () => {
  const middleware = requireFrontendOrigin("http://localhost:3000");
  const call = (method, origin) => new Promise((resolve) => middleware({ method, get: () => origin }, {}, resolve));
  assert.equal(await call("POST", "http://localhost:3000"), undefined);
  assert.equal((await call("PATCH", "https://attacker.example")).code, "ORIGIN_NOT_ALLOWED");
  assert.equal(await call("GET"), undefined);
});
