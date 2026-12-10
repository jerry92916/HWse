# week11FINAL-cardex寶可夢卡牌市價追蹤、估價與展示系統
# 資工四 | 111210529 | 陳宏傑

繁體中文寶可夢卡牌圖鑑與收藏管理網站，可瀏覽卡牌、追蹤市場價格及估算收藏價值。

**[網站(部署到 Cloudflare Pages)](<https://cardex-api.cardex-tcg.workers.dev>)**

## 功能

- 搜尋卡牌、查看圖片與卡片資料；只顯示來源有提供圖片的卡牌。
- 管理收藏與願望清單，查看收藏估值和價格趨勢。
- 設定價格提醒，透過 Discord 或自訂 webhook 通知。
- 提供 REST API、TypeScript SDK／CLI 和 Python CLI。

## 架構

```text
React + Vite ── /api ──> Cloudflare Worker ──> D1
                              ├─ TCGdex：卡牌資料與圖片
                              ├─ Cardmarket：EUR 行情
                              └─ TCG Price Lookup（選用）：TCGplayer USD 行情
```

- `apps/web`：React 網站介面。
- `apps/worker`：REST API、定時同步、圖片代理及價格提醒。
- `packages/shared`、`packages/sdk`、`packages/python`：共用邏輯與 API 用戶端。
- 卡牌與行情資料儲存在 D1；個人收藏資料儲存在瀏覽器 `localStorage`。

## 本機啟動

需要 Node.js 與 npm。先啟動 Worker：

```sh
npm install
npm run dev:worker
```

再於另一個終端機啟動網站：

```sh
npm run dev
```

## 行情與資料

預設使用 TCGdex 卡牌資料及 Cardmarket 行情；設定 `TCG_API_KEY` 可選用 TCG Price Lookup。行情並非每張卡都有，沒有價格時會顯示「—」。價格歷史從實際同步後累積，資料不足時趨勢會標示為示意資料。

本機金鑰放在 `apps/worker/.dev.vars`；部署時使用 Cloudflare Worker secret。不要將金鑰提交至原始碼。

## 部署

登入 Cloudflare、建立 D1，並將建立時取得的資料庫 ID 填入 `apps/worker/wrangler.toml` 的 `database_id`：

```sh
npx wrangler login
npx wrangler d1 create cardex-prices
npx wrangler d1 migrations apply cardex-prices --remote --config apps/worker/wrangler.toml
npm run deploy
```

選用 TCG Price Lookup 時，另外設定 Worker secret：

```sh
npx wrangler secret put TCG_API_KEY --config apps/worker/wrangler.toml
```

## 開發指令與 API

| 指令 | 用途 |
| --- | --- |
| `npm run build` | 建置網站與套件 |
| `npm test` | 執行測試 |
| `npm run typecheck:worker` | 檢查 Worker 型別 |
| `npm run deploy` | 部署網站與 Worker |  
OpenAPI 規格位於 [`apps/worker/openapi.yaml`](./apps/worker/openapi.yaml)。



