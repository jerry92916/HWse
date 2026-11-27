const DEFAULT_BASE_URL = "https://api.openai.com/v1";

function normalizeApiKey(value) {
  if (typeof value !== "string") {
    throw new Error("請輸入 API 金鑰。");
  }
  const apiKey = value.trim();
  if (
    !apiKey ||
    apiKey.length > 2048 ||
    /[^\x21-\x7E]/.test(apiKey) ||
    /^Bearer\s/i.test(apiKey) ||
    ((apiKey.startsWith('"') && apiKey.endsWith('"')) ||
      (apiKey.startsWith("'") && apiKey.endsWith("'")))
  ) {
    throw new Error(
      "API 金鑰格式無效。請輸入單行金鑰，不要加引號、Bearer 前綴或空格。",
    );
  }
  return apiKey;
}

async function chatCompletion({
  messages,
  model,
  tools,
  apiKey: suppliedApiKey,
  baseUrl: suppliedBaseUrl,
  fetchImpl = globalThis.fetch,
}) {
  const configuredApiKey = suppliedApiKey ?? process.env.OPENAI_API_KEY;
  if (!configuredApiKey) {
    throw new Error("尚未設定 API 金鑰。");
  }
  const apiKey = normalizeApiKey(configuredApiKey);

  const baseUrl = (
    suppliedBaseUrl || process.env.OPENAI_BASE_URL || DEFAULT_BASE_URL
  ).replace(/\/+$/, "");
  const body = { model, messages };
  if (tools) body.tools = tools;

  let response;
  try {
    response = await fetchImpl(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  } catch (error) {
    const causeCode = error.cause?.code;
    const causeMessage = error.cause?.message || error.message;
    const safeCauseMessage = causeMessage
      .replaceAll(apiKey, "[API key]")
      .replaceAll(baseUrl, "[API endpoint]")
      .replace(/Bearer\s+\S+/gi, "Bearer [REDACTED]");
    const reason = [causeCode, safeCauseMessage].filter(Boolean).join(": ");
    throw new Error(
      `無法連線到 LLM API（${reason}）。請檢查網路、防火牆與 OPENAI_BASE_URL。`,
    );
  }

  const rawBody = await response.text();
  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    throw new Error(
      `API 回應不是有效 JSON（HTTP ${response.status}）。`,
    );
  }

  if (!response.ok) {
    const detail = payload.error?.message || response.statusText;
    throw new Error(`HTTP ${response.status}: ${detail}`);
  }

  const choice = payload.choices?.[0];
  if (!choice?.message) {
    throw new Error("API 回應缺少 choices[0].message。");
  }

  return {
    message: choice.message,
    content: choice.message.content || "",
    usage: payload.usage || null,
  };
}

module.exports = { chatCompletion, normalizeApiKey };
