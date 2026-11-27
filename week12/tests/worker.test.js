const test = require("node:test");
const assert = require("node:assert/strict");
const { handleRequest } = require("../src/worker-handler");

function createRequest(path, { method = "GET", body } = {}) {
  return new Request(`https://example.workers.dev${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

test("Cloudflare config reports secret-based key management without exposing the secret", async () => {
  const response = await handleRequest(createRequest("/api/config"), {
    OPENAI_API_KEY: "test-secret",
    ASSETS: { fetch: async () => new Response("asset") },
  });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    model: "gpt-4o-mini",
    configured: true,
    keyManagedByCloudflare: true,
  });
});

test("Cloudflare chat reports missing secret without calling the API", async () => {
  const response = await handleRequest(
    createRequest("/api/chat", {
      method: "POST",
      body: { mode: "direct", message: "hello" },
    }),
    { ASSETS: { fetch: async () => new Response("asset") } },
  );

  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /wrangler secret put OPENAI_API_KEY/);
});

test("Cloudflare rejects web-form key setup and serves other paths as assets", async () => {
  const env = {
    ASSETS: { fetch: async () => new Response("static asset") },
  };
  const configResponse = await handleRequest(
    createRequest("/api/config", { method: "POST", body: { apiKey: "test-key" } }),
    env,
  );
  assert.equal(configResponse.status, 405);
  assert.doesNotMatch(JSON.stringify(await configResponse.json()), /test-key/);

  const assetResponse = await handleRequest(createRequest("/"), env);
  assert.equal(await assetResponse.text(), "static asset");
});
