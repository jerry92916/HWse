# week12:從 LLM API 到 Agent

**資工四｜111210529｜陳宏傑**  
[AI 對話(包含寫書)](https://share.gemini.google/1qkYNHYXPdKb)  
[實作示範網站(部署到 Cloudflare Pages)](https://llm-to-agent-111210529.pages.dev/)

這個互動式專案逐步展示三種能力：

1. **LLM API**：將單一問題送到模型，取得一次回答。
2. **Chat + Memory**：由應用程式保留對話歷史，並在每次請求時一併傳送。
3. **Agent + Tools**：模型可要求後端執行計算或查詢時間；後端回傳工具結果後，模型再整理最終回答。

## 啟動

需要 Node.js 18 或以上版本，以及支援 OpenAI Chat Completions API 的服務和 API 金鑰。

在 `week12` 資料夾安裝相依套件並啟動：

```powershell
npm install
npm start
```

瀏覽器開啟 <http://localhost:3000>，在右側「API 金鑰設定」欄位輸入金鑰。設定時金鑰送到本機伺服器；提問時伺服器會用金鑰向設定的 LLM API 驗證。金鑰只暫存在伺服器記憶體，重啟後需重新輸入，不會寫入檔案。

也可以在啟動伺服器前設定 `OPENAI_API_KEY` 環境變數。可選擇覆寫模型名稱或 API 端點：

```powershell
$env:OPENAI_MODEL = "gpt-4o-mini"
$env:OPENAI_BASE_URL = "https://api.openai.com/v1"
```

API 金鑰設定表單只連到綁定 `127.0.0.1` 的本機伺服器。請只輸入你信任的 LLM API 金鑰；實際提問時，金鑰會由伺服器送至 `OPENAI_BASE_URL` 指定的 API 端點。若未設定金鑰，介面仍可開啟，並提示使用者先輸入金鑰。

## Agent 的執行流程

```text
使用者問題
  → 模型回覆，或要求呼叫工具
  → 伺服器執行工具並回傳結果
  → 模型讀取結果並回答（必要時繼續呼叫工具）
```

工具使用 OpenAI 相容的 `tools` / `tool_calls` 格式。範例提供安全算式解析器（加減乘除與括號）和 UTC 時間工具，並限制工具迴圈最多五輪。

## 測試

```powershell
npm test
```

## 部署到 Cloudflare Pages

先登入 Wrangler，並在 `week12` 資料夾建立 Pages 專案及部署：

```powershell
npx wrangler login
npx wrangler pages project create llm-to-agent-111210529 --production-branch main # 首次部署才需要
npx wrangler pages deploy public --project-name llm-to-agent-111210529
```

部署完成後，Wrangler 會輸出 `pages.dev` 網站網址。要啟用聊天功能，先確認 OpenAI API 帳戶有可用額度，再將金鑰設為 Cloudflare Pages Secret：

```powershell
npx wrangler pages secret put OPENAI_API_KEY --project-name llm-to-agent-111210529
```

依提示在終端機輸入金鑰；不要將金鑰貼到網頁或提交至 Git。也可在 Cloudflare Pages 專案設定 `OPENAI_MODEL` 或 `OPENAI_BASE_URL` 環境變數。此範例的聊天 API 對網站訪客公開，任何人都可能使用你的 API 額度；設定金鑰前請確認你接受此風險。
