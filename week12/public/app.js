const MODES = {
  direct: {
    title: "直接呼叫 LLM",
    explainer: "每次只傳送你最新的問題。模型不會自動記住前一輪對話，也不會使用外部工具。",
    conceptTitle: "一次請求",
    conceptCopy: "應用程式把 prompt 傳給模型，收到文字後直接呈現。每次請求彼此獨立。",
    flow: ["你的問題", "LLM API", "文字回答"],
  },
  chat: {
    title: "加入對話記憶",
    explainer: "每次呼叫都會把前面的對話一起送出。模型沒有永久記憶，是應用程式負責管理脈絡。",
    conceptTitle: "記憶在應用程式",
    conceptCopy: "對話歷史被重新包進下一次 API 請求。歷史越長，通常消耗的 token 也越多。",
    flow: ["對話歷史", "LLM API", "更新歷史"],
  },
  agent: {
    title: "讓 Agent 使用工具",
    explainer: "模型可要求計算機或時間工具。後端執行工具、回傳結果，再讓模型整理成答案。",
    conceptTitle: "模型 + 工具 + 迴圈",
    conceptCopy: "Agent 不是只呼叫一次 API：它根據工具結果繼續行動，直到產生最終回答。",
    flow: ["LLM 決策", "工具執行", "回傳觀察", "LLM 回答"],
  },
};

const tabs = document.querySelectorAll(".mode-tab");
const form = document.querySelector("#chat-form");
const input = document.querySelector("#message-input");
const messagesElement = document.querySelector("#messages");
const sendButton = document.querySelector("#send-button");
const errorElement = document.querySelector("#error-message");
const apiKeyForm = document.querySelector("#api-key-form");
const apiKeyInput = document.querySelector("#api-key-input");
const apiKeySubmit = document.querySelector("#api-key-submit");
const apiKeyFeedback = document.querySelector("#api-key-feedback");
const history = [];
let mode = "direct";

function updateApiStatus(config) {
  const pill = document.querySelector(".status-pill");
  const cloudManaged = Boolean(config.keyManagedByCloudflare);
  pill.classList.toggle("is-ready", config.configured);
  pill.classList.toggle("is-error", !config.configured);
  document.querySelector("#api-status").textContent = config.configured
    ? `金鑰已設定 · ${config.model}`
    : "請設定 API 金鑰";
  document.querySelector("#api-key-kicker").textContent = cloudManaged
    ? "CLOUDFLARE SETUP"
    : "LOCAL SETUP";
  document.querySelector("#api-key-heading").textContent = cloudManaged
    ? "Cloudflare API 金鑰"
    : "API 金鑰設定";
  document.querySelector("#api-key-description").textContent = cloudManaged
    ? "此網站的聊天 API 對所有訪客開放。金鑰由 Cloudflare Secret 管理，不要在網頁輸入；部署者可在專案資料夾執行 npx wrangler secret put OPENAI_API_KEY。"
    : "在此輸入金鑰，設定時只送到本機伺服器。提問時伺服器會用金鑰連線至 LLM API；金鑰不會寫入檔案，重啟後需重新輸入。";
  apiKeyForm.hidden = cloudManaged;
  document.querySelector("#privacy-note-copy").textContent = cloudManaged
    ? "API 金鑰由 Cloudflare Worker Secret 保管，瀏覽器不會取得金鑰。此聊天 API 公開，訪客可使用 API 額度。"
    : "金鑰只暫存於本機伺服器記憶體。設定時送到本機；提問時伺服器會用它連線至你設定的 LLM API，不會寫入檔案。";
}

function renderMode() {
  const details = MODES[mode];
  document.querySelector("#mode-title").textContent = details.title;
  document.querySelector("#mode-explainer").textContent = details.explainer;
  document.querySelector("#concept-title").textContent = details.conceptTitle;
  document.querySelector("#concept-copy").textContent = details.conceptCopy;
  document.querySelector("#flow-diagram").replaceChildren(
    ...details.flow.flatMap((label, index) => {
      const node = document.createElement("span");
      node.className = `flow-node${index === 0 ? " is-highlight" : ""}`;
      node.textContent = label;
      if (index === details.flow.length - 1) return [node];
      const arrow = document.createElement("span");
      arrow.className = "flow-arrow";
      arrow.textContent = "→";
      return [node, arrow];
    }),
  );
  tabs.forEach((tab) => {
    const selected = tab.dataset.mode === mode;
    tab.classList.toggle("is-active", selected);
    tab.setAttribute("aria-current", selected ? "step" : "false");
  });
}

function appendMessage(role, content) {
  const message = document.createElement("div");
  message.className = `message ${role}`;
  const avatar = document.createElement("span");
  avatar.className = "message-avatar";
  avatar.textContent = role === "user" ? "YOU" : "✳";
  const text = document.createElement("div");
  text.className = "message-content";
  text.textContent = content;
  message.append(avatar, text);
  messagesElement.append(message);
  messagesElement.scrollTop = messagesElement.scrollHeight;
}

function renderTrace(trace = [], emptyMessage = "本次沒有呼叫工具。") {
  const container = document.querySelector("#trace-content");
  document.querySelector("#trace-count").textContent =
    `${trace.length} ${trace.length === 1 ? "STEP" : "STEPS"}`;
  if (trace.length === 0) {
    const empty = document.createElement("div");
    empty.className = "trace-empty";
    const icon = document.createElement("span");
    icon.textContent = "⌁";
    const message = document.createElement("p");
    message.textContent = emptyMessage;
    empty.append(icon, message);
    container.replaceChildren(empty);
    return;
  }

  const steps = trace.map((item, index) => {
    const step = document.createElement("div");
    step.className = "trace-step";
    const title = document.createElement("strong");
    title.textContent = `${String(index + 1).padStart(2, "0")} / ${item.name}`;
    const argumentsView = document.createElement("div");
    argumentsView.className = "trace-detail";
    argumentsView.textContent = item.arguments;
    const result = document.createElement("div");
    result.className = "trace-result";
    result.textContent = `↳ ${JSON.stringify(item.result)}`;
    step.append(title, argumentsView, result);
    return step;
  });
  container.replaceChildren(...steps);
}

async function sendMessage(message) {
  errorElement.hidden = true;
  messagesElement.querySelector(".welcome-card")?.remove();
  appendMessage("user", message);
  const previousHistory = history.slice(-20);
  history.push({ role: "user", content: message });
  renderTrace([], "等待本次回覆完成。");
  sendButton.disabled = true;
  sendButton.textContent = "…";

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode, message, history: previousHistory }),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || `HTTP ${response.status}`);
    appendMessage("assistant", payload.reply);
    history.push({ role: "assistant", content: payload.reply });
    renderTrace(payload.trace, "模型直接回答，沒有呼叫工具。");
  } catch (error) {
    if (history.at(-1)?.role === "user" && history.at(-1).content === message) {
      history.pop();
    }
    errorElement.textContent = error.message;
    errorElement.hidden = false;
    renderTrace([], "請求未完成，沒有取得工具執行結果。");
  } finally {
    sendButton.disabled = false;
    sendButton.textContent = "↑";
    input.focus();
  }
}

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    mode = tab.dataset.mode;
    renderMode();
  });
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const message = input.value.trim();
  if (!message || sendButton.disabled) return;
  input.value = "";
  input.style.height = "auto";
  sendMessage(message);
});

input.addEventListener("input", () => {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 130)}px`;
});

input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

document.querySelector("#clear-button").addEventListener("click", () => {
  history.length = 0;
  messagesElement.replaceChildren(
    Object.assign(document.createElement("div"), {
      className: "welcome-card",
      innerHTML:
        '<span class="welcome-icon">✳</span><p>從一個問題開始，觀察系統如何逐步變得更有能力。</p><div class="suggestions"><button type="button" class="suggestion" data-prompt="請用一句話解釋什麼是大型語言模型。">解釋什麼是 LLM</button><button type="button" class="suggestion" data-prompt="你還記得我剛剛問過什麼嗎？">測試對話記憶</button><button type="button" class="suggestion" data-prompt="幫我計算 (128 * 3 + 64) / 4，並告訴我現在的 UTC 時間。">測試 Agent 工具</button></div>',
    }),
  );
  errorElement.hidden = true;
  renderTrace([], "切換到 Agent 模式並提出問題，這裡會顯示工具呼叫與執行流程。");
});

messagesElement.addEventListener("click", (event) => {
  const suggestion = event.target.closest("[data-prompt]");
  if (!suggestion) return;
  input.value = suggestion.dataset.prompt;
  form.requestSubmit();
});

apiKeyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  apiKeyFeedback.hidden = true;
  apiKeySubmit.disabled = true;
  apiKeySubmit.textContent = "設定中…";
  try {
    const response = await fetch("/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiKey: apiKeyInput.value }),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || `HTTP ${response.status}`);
    apiKeyInput.value = "";
    updateApiStatus(payload);
    apiKeyFeedback.textContent =
      "已設定。金鑰只暫存在本機伺服器記憶體，重啟後需重新輸入。";
    apiKeyFeedback.classList.remove("is-error");
    apiKeyFeedback.hidden = false;
  } catch (error) {
    apiKeyFeedback.textContent = error.message;
    apiKeyFeedback.classList.add("is-error");
    apiKeyFeedback.hidden = false;
  } finally {
    apiKeySubmit.disabled = false;
    apiKeySubmit.textContent = "儲存到本機";
  }
});

fetch("/api/config")
  .then((response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  })
  .then((config) => {
    updateApiStatus(config);
  })
  .catch(() => {
    document.querySelector("#api-status").textContent = "後端尚未啟動";
    document.querySelector(".status-pill").classList.add("is-error");
  });

renderMode();
renderTrace([], "切換到 Agent 模式並提出問題，這裡會顯示工具呼叫與執行流程。");
