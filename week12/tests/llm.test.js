const test = require("node:test");
const assert = require("node:assert/strict");
const { chatCompletion } = require("../src/llm");

test("LLM rejects API keys with invalid header characters before making a request", async () => {
  const savedApiKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "test-secret\ninjected";
  let fetchCalled = false;

  try {
    await assert.rejects(
      chatCompletion({
        messages: [{ role: "user", content: "hello" }],
        model: "test-model",
        fetchImpl: async () => {
          fetchCalled = true;
        },
      }),
      /API 金鑰格式無效/,
    );
    assert.equal(fetchCalled, false);
  } finally {
    if (savedApiKey === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = savedApiKey;
    }
  }
});

test("LLM accepts an API key supplied by the local setup form", async () => {
  const savedApiKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  let authorization;

  try {
    const result = await chatCompletion({
      messages: [{ role: "user", content: "hello" }],
      model: "test-model",
      apiKey: "test-key-not-real",
      fetchImpl: async (_url, options) => {
        authorization = options.headers.Authorization;
        return new Response(
          JSON.stringify({
            choices: [{ message: { role: "assistant", content: "hello" } }],
          }),
          { status: 200 },
        );
      },
    });
    assert.equal(authorization, "Bearer test-key-not-real");
    assert.equal(result.content, "hello");
  } finally {
    if (savedApiKey === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = savedApiKey;
    }
  }
});

test("LLM network failures include a diagnostic without exposing the API key", async () => {
  const savedApiKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "test-secret";

  try {
    await assert.rejects(
      chatCompletion({
        messages: [{ role: "user", content: "hello" }],
        model: "test-model",
        fetchImpl: async () => {
          const error = new TypeError("fetch failed");
          error.cause = Object.assign(new Error("connection refused"), {
            code: "ECONNREFUSED",
          });
          throw error;
        },
      }),
      (error) => {
        assert.match(error.message, /ECONNREFUSED/);
        assert.match(error.message, /connection refused/);
        assert.match(error.message, /OPENAI_BASE_URL/);
        assert.doesNotMatch(error.message, /test-secret/);
        return true;
      },
    );
  } finally {
    if (savedApiKey === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = savedApiKey;
    }
  }
});
