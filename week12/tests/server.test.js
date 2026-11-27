const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../server");

test("HTTP app serves the playground and explains missing API configuration", async () => {
  const savedApiKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;

  const server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  try {
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const page = await fetch(baseUrl);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /LLM API/);

    const config = await fetch(`${baseUrl}/api/config`);
    assert.deepEqual(await config.json(), {
      model: "gpt-4o-mini",
      configured: false,
    });

    const invalidRequest = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "invalid", message: "hello" }),
    });
    assert.equal(invalidRequest.status, 400);

    const missingKeyRequest = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "direct", message: "hello" }),
    });
    assert.equal(missingKeyRequest.status, 503);
    const missingKeyError = (await missingKeyRequest.json()).error;
    assert.match(missingKeyError, /API 金鑰設定/);

    const invalidKeyRequest = await fetch(`${baseUrl}/api/config`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: baseUrl,
      },
      body: JSON.stringify({ apiKey: "bad\nkey" }),
    });
    assert.equal(invalidKeyRequest.status, 400);

    const crossOriginRequest = await fetch(`${baseUrl}/api/config`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://example.com",
      },
      body: JSON.stringify({ apiKey: "test-key-not-real" }),
    });
    assert.equal(crossOriginRequest.status, 403);

    const configureRequest = await fetch(`${baseUrl}/api/config`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: baseUrl,
      },
      body: JSON.stringify({ apiKey: "test-key-not-real" }),
    });
    assert.equal(configureRequest.status, 200);
    const configured = await configureRequest.json();
    assert.deepEqual(configured, {
      configured: true,
      model: "gpt-4o-mini",
    });
    assert.equal(JSON.stringify(configured).includes("test-key-not-real"), false);

    const updatedConfig = await fetch(`${baseUrl}/api/config`);
    assert.deepEqual(await updatedConfig.json(), {
      model: "gpt-4o-mini",
      configured: true,
    });
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    if (savedApiKey === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = savedApiKey;
    }
  }
});
