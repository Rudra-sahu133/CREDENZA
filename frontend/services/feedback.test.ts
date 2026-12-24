import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register(
  `data:text/javascript,${encodeURIComponent(
    `import { existsSync } from "node:fs";
     import { fileURLToPath, pathToFileURL } from "node:url";
     import path from "node:path";
     const root = ${JSON.stringify(new URL("../", import.meta.url).href)};
     export async function resolve(specifier, context, nextResolve) {
       if (specifier.startsWith("@/")) {
         const base = path.join(fileURLToPath(root), specifier.slice(2));
         const target = existsSync(base + ".ts") ? base + ".ts" : base + ".tsx";
         return { shortCircuit: true, url: pathToFileURL(target).href };
       }
       if ((specifier.startsWith("./") || specifier.startsWith("../")) && !specifier.endsWith(".ts") && !specifier.endsWith(".tsx")) {
         const parentDir = path.dirname(fileURLToPath(context.parentURL));
         const candidate = path.join(parentDir, specifier + ".ts");
         if (existsSync(candidate)) {
           return { shortCircuit: true, url: pathToFileURL(candidate).href };
         }
       }
       return nextResolve(specifier, context);
     }`,
  )}`,
);

const { clearCsrfToken, fetchCurrentUser } =
  (await import(new URL("./auth.ts", import.meta.url).href)) as typeof import("./auth");
const { FeedbackApiError, submitFeedback } =
  (await import(new URL("./feedback.ts", import.meta.url).href)) as typeof import("./feedback");

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("submitFeedback sends CSRF token and returns created feedback", async () => {
  const originalFetch = globalThis.fetch;
  clearCsrfToken();

  try {
    globalThis.fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/api/auth/me")) {
        return jsonResponse({ user: { id: "u1" }, csrfToken: "csrf-fb" });
      }
      assert.ok(url.endsWith("/api/feedback"));
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("X-CSRF-Token"), "csrf-fb");
      const parsed = JSON.parse(String(init?.body));
      assert.deepEqual(parsed, { rating: 5, category: "UI_UX", comments: "Nice" });
      return jsonResponse({
        feedback: {
          id: "fb-1",
          rating: 5,
          category: "UI_UX",
          comments: "Nice",
          workspaceType: "PERSONAL",
          createdAt: "2026-12-24T00:00:00.000Z",
        },
      }, 201);
    };

    await fetchCurrentUser();
    const result = await submitFeedback({ rating: 5, category: "UI_UX", comments: "Nice" });
    assert.equal(result.id, "fb-1");
    assert.equal(result.rating, 5);

    globalThis.fetch = async () => jsonResponse({ error: "Rating invalid", code: "INVALID_FEEDBACK_RATING" }, 400);
    await assert.rejects(
      submitFeedback({ rating: 0, category: "GENERAL" }),
      (err) => err instanceof FeedbackApiError && err.status === 400 && err.code === "INVALID_FEEDBACK_RATING",
    );
  } finally {
    globalThis.fetch = originalFetch;
    clearCsrfToken();
  }
});
