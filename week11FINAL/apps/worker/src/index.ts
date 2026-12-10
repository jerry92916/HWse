import {
  AlertInputSchema,
  AlertSchema,
  calculateCollectionValue,
  CardDetailsSchema,
  CardListResponseSchema,
  CardSetListResponseSchema,
  CardSchema,
  CollectionValuationSchema,
  convertCurrency,
  CurrencySchema,
  ExchangeRatesSchema,
  HistoryResponseSchema,
  normalizeTcgLookupCard,
  NormalizedPriceRecordSchema,
  PricePointSchema,
  supportedCurrencies,
  TcgLookupCardSchema,
  ValuationInputSchema,
  type Card,
  type CardListResponse,
  type Currency,
  type ExchangeRates,
  type PricePoint
} from "@cardex/shared";
import { resolveTcgDexCardImage, tcgDexImageUrl } from "./catalog-image";
import { z } from "zod";

interface Env {
  DB: D1Database;
  TCGDEX_LANGUAGE?: string;
  TCGDEX_TRANSLATION_LANGUAGE?: string;
  TCGDEX_SET_IDS?: string;
  TCGDEX_SET_BATCH_SIZE?: string;
  TCGDEX_PRICE_SYNC_LIMIT?: string;
  EXCHANGE_RATE_API_URL?: string;
  TCG_API_KEY?: string;
  TCG_LOOKUP_GAME?: string;
  ALLOWED_ORIGIN?: string;
  ALERT_WEBHOOK_URL?: string;
  DISCORD_WEBHOOK_URL?: string;
}

interface D1Card {
  id: string;
  name: string;
  name_ja: string;
  name_zh: string;
  set_id: string;
  set_name: string;
  set_name_zh: string;
  rarity: string;
  image: string | null;
  market_price: number | null;
  currency: string;
  source: string;
  updated_at: string | null;
  details_json: string | null;
  details_language: "zh-tw" | "ja" | null;
}

interface D1History {
  observed_at: string;
  price: number;
  currency: string;
  language: string;
  condition: string;
}

interface D1ExchangeRates {
  base_currency: string;
  rates_json: string;
  source: string;
  updated_at: string;
}

interface D1ProviderCache {
  response_json: string;
  fetched_at: string;
}

class TcgLookupApiError extends Error {
  constructor(
    readonly status: number,
    readonly retryAfter: string | null = null
  ) {
    super(`TCG Price Lookup API 回應 HTTP ${status}。`);
    this.name = "TcgLookupApiError";
  }
}

const TcgLookupSearchResponseSchema = z.object({
  data: z.array(TcgLookupCardSchema),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative()
});

const TcgLookupSetsResponseSchema = z.object({
  data: z.array(z.object({
    id: z.string(),
    slug: z.string().min(1),
    name: z.string(),
    game: z.string(),
    count: z.number().int().nonnegative()
  }).passthrough()),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative()
});

const TcgDexPricingSchema = z.object({
  avg: z.number().nonnegative().nullable().optional(),
  trend: z.number().nonnegative().nullable().optional(),
  low: z.number().nonnegative().nullable().optional(),
  avg7: z.number().nonnegative().nullable().optional(),
  avg30: z.number().nonnegative().nullable().optional(),
  updated: z.string().optional()
});

const TcgDexCardSchema = z.object({
  id: z.string(),
  name: z.string(),
  image: z.string().url().nullable().optional(),
  rarity: z.string().optional(),
  set: z.object({ id: z.string().optional(), name: z.string().optional() }).optional(),
  pricing: z.object({
    cardmarket: TcgDexPricingSchema.nullable().optional()
  }).optional(),
  category: z.string().optional(),
  illustrator: z.string().optional(),
  localId: z.string().optional(),
  dexId: z.array(z.number()).optional(),
  hp: z.union([z.string(), z.number()]).nullable().optional(),
  types: z.array(z.string()).optional(),
  stage: z.string().optional(),
  suffix: z.string().optional(),
  regulationMark: z.string().optional(),
  attacks: z.array(z.unknown()).optional(),
  abilities: z.array(z.unknown()).optional(),
  weaknesses: z.array(z.unknown()).optional(),
  resistances: z.array(z.unknown()).optional(),
  retreat: z.number().nullable().optional()
}).passthrough();

const TcgDexSetSchema = z.object({
  id: z.string(),
  name: z.string(),
  cards: z.array(z.object({
    id: z.string(),
    name: z.string(),
    image: z.string().url().nullable().optional()
  }))
});

const TcgDexSetIndexSchema = z.array(z.object({
  id: z.string(),
  name: z.string(),
  cardCount: z.object({ total: z.number().int().nonnegative() }).optional()
}).passthrough());

const CatalogQueueSchema = z.object({
  signature: z.string(),
  setIds: z.array(z.string()),
  translatedSetIds: z.array(z.string()),
  cursor: z.number().int().nonnegative(),
  completedAt: z.string().nullable()
});

const ExchangeRateProviderSchema = z.object({
  result: z.literal("success"),
  base_code: z.string(),
  time_last_update_unix: z.number().int().positive(),
  rates: z.record(z.string(), z.number().finite().positive())
});

const allowedCurrencies = new Set<string>(supportedCurrencies);

function jsonResponse(data: unknown, status: number, origin: string, headers?: HeadersInit): Response {
  return Response.json(data, {
    status,
    headers: {
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "content-type",
      "cache-control": "no-store",
      ...headers
    }
  });
}

function cardFromRow(row: D1Card): Card {
  return CardSchema.parse({
    id: row.id,
    name: row.name_zh || row.name_ja || row.name,
    nameJa: row.name_ja,
    nameZh: row.name_zh,
    setName: row.set_name,
    setNameZh: row.set_name_zh,
    setId: row.set_id,
    rarity: row.rarity,
    image: row.image,
    marketPrice: row.market_price,
    currency: row.currency,
    source: row.source,
    updatedAt: row.updated_at,
    details: row.details_json ? JSON.parse(row.details_json) : null,
    detailsLanguage: row.details_language
  });
}

function validOrigin(request: Request, env: Env): string {
  const origin = request.headers.get("origin");
  const configuredOrigin = env.ALLOWED_ORIGIN ?? "http://localhost:5173";
  const configuredOrigins = configuredOrigin.split(",").map((item) => item.trim()).filter(Boolean);
  if (!origin) return configuredOrigins[0] ?? configuredOrigin;
  if (configuredOrigins.includes(origin)) return origin;
  return "null";
}

async function readTcgLookupCache(
  env: Env,
  cacheKey: string,
  maxAgeMs: number
): Promise<unknown | null> {
  const cached = await env.DB.prepare(
    "SELECT response_json, fetched_at FROM tcg_lookup_cache WHERE cache_key = ?"
  ).bind(cacheKey).first<D1ProviderCache>();
  if (!cached) return null;
  const age = Date.now() - Date.parse(cached.fetched_at);
  if (!Number.isFinite(age) || age < 0 || age > maxAgeMs) return null;
  return JSON.parse(cached.response_json);
}

async function writeTcgLookupCache(env: Env, cacheKey: string, value: unknown): Promise<void> {
  const now = new Date();
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO tcg_lookup_cache (cache_key, response_json, fetched_at) VALUES (?, ?, ?) ON CONFLICT(cache_key) DO UPDATE SET response_json = excluded.response_json, fetched_at = excluded.fetched_at"
    ).bind(cacheKey, JSON.stringify(value), now.toISOString()),
    env.DB.prepare("DELETE FROM tcg_lookup_cache WHERE fetched_at < ?")
      .bind(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString())
  ]);
}

async function fetchTcgLookup(
  env: Env,
  path: string,
  apiKey = env.TCG_API_KEY
): Promise<unknown> {
  if (!apiKey) throw new Error("TCG Price Lookup API key 未設定。");
  let response = await requestTcgLookup(path, apiKey);
  const retryAfter = response.headers.get("retry-after");
  if (response.status === 429 && retryAfter && Number(retryAfter) > 0 && Number(retryAfter) <= 5) {
    await new Promise((resolve) => setTimeout(resolve, Number(retryAfter) * 1000));
    response = await requestTcgLookup(path, apiKey);
  }
  if (!response.ok) {
    throw new TcgLookupApiError(response.status, response.headers.get("retry-after"));
  }
  return response.json();
}

function requestTcgLookup(path: string, apiKey: string): Promise<Response> {
  return fetch(`https://api.tcgpricelookup.com/v1${path}`, {
    headers: {
      accept: "application/json",
      "X-API-Key": apiKey
    },
    signal: AbortSignal.timeout(15000)
  });
}

async function persistTcgLookupCards(env: Env, cards: readonly Card[]): Promise<void> {
  const observedAt = new Date().toISOString();
  const statements = cards.flatMap((card) => {
    const update = env.DB.prepare(
      "INSERT INTO cards (id, name, name_ja, name_zh, set_id, set_name, set_name_zh, rarity, image, market_price, currency, source, updated_at) VALUES (?, ?, ?, '', ?, ?, '', ?, ?, ?, 'USD', 'TCG Price Lookup / TCGplayer', ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, name_ja = excluded.name_ja, set_id = excluded.set_id, set_name = excluded.set_name, rarity = excluded.rarity, image = COALESCE(excluded.image, cards.image), market_price = COALESCE(excluded.market_price, cards.market_price), currency = CASE WHEN excluded.market_price IS NULL THEN cards.currency ELSE 'USD' END, source = CASE WHEN excluded.market_price IS NULL THEN cards.source ELSE excluded.source END, updated_at = excluded.updated_at"
    ).bind(
      card.id,
      card.name,
      card.nameJa,
      card.setId,
      card.setName,
      card.rarity,
      card.image,
      card.marketPrice,
      card.updatedAt
    );
    if (card.marketPrice === null) return [update];
    const record = NormalizedPriceRecordSchema.parse({
      cardId: card.id,
      price: card.marketPrice,
      currency: "USD",
      source: card.source,
      observedAt,
      language: card.nameJa ? "ja" : "unknown",
      condition: "near_mint"
    });
    return [
      update,
      env.DB.prepare(
        "INSERT INTO price_history (card_id, price, currency, source, observed_at, language, condition, snapshot_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(card_id, source, snapshot_date, language, condition) DO NOTHING"
      ).bind(
        record.cardId,
        record.price,
        record.currency,
        record.source,
        record.observedAt,
        record.language,
        record.condition,
        record.observedAt.slice(0, 10)
      )
    ];
  });
  for (let offset = 0; offset < statements.length; offset += 100) {
    await env.DB.batch(statements.slice(offset, offset + 100));
  }
  if (cards.some((card) => card.marketPrice !== null)) await triggerDueAlerts(env);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = validOrigin(request, env);
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": origin,
          "access-control-allow-methods": "GET, POST, OPTIONS",
          "access-control-allow-headers": "content-type",
          "access-control-max-age": "86400"
        }
      });
    }

    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith("/api/images/tcgdex/") && request.method === "GET") {
        const imageUrl = tcgDexImageUrl(url.pathname);
        if (!imageUrl) return jsonResponse({ error: "TCGdex 圖片路徑格式錯誤。" }, 400, origin);

        const response = await fetch(imageUrl, {
          headers: { accept: "image/webp,image/*" },
          signal: AbortSignal.timeout(10000)
        });
        if (!response.ok) {
          if (response.status !== 404) console.error(`TCGdex 圖片服務回應 HTTP ${response.status}。`);
          return new Response(null, { status: response.status === 404 ? 404 : 502 });
        }

        const contentType = response.headers.get("content-type");
        if (!contentType?.startsWith("image/")) {
          console.error("TCGdex 圖片服務回傳非圖片內容。");
          return new Response(null, { status: 502 });
        }
        return new Response(response.body, {
          headers: {
            "access-control-allow-origin": origin,
            "cache-control": "public, max-age=31536000, immutable",
            "content-type": contentType,
            "x-content-type-options": "nosniff"
          }
        });
      }

      if (url.pathname === "/api/health" && request.method === "GET") {
        return jsonResponse({
          status: "ok",
          source: env.TCG_API_KEY ? "TCG Price Lookup / TCGplayer" : "TCGdex / Cardmarket"
        }, 200, origin);
      }

      if (url.pathname === "/api/sets" && request.method === "GET") {
        if (env.TCG_API_KEY) {
          const game = env.TCG_LOOKUP_GAME ?? "pokemon-jp";
          const cacheKey = `sets:${game}`;
          const cached = await readTcgLookupCache(env, cacheKey, 24 * 60 * 60 * 1000);
          let sets: z.infer<typeof CardSetListResponseSchema>;
          if (cached) {
            sets = CardSetListResponseSchema.parse(cached);
          } else {
            const providerSets = TcgLookupSetsResponseSchema.parse(await fetchTcgLookup(
              env,
              `/sets?game=${encodeURIComponent(game)}&limit=200&offset=0`
            ));
            sets = CardSetListResponseSchema.parse({
              sets: providerSets.data.map((set) => ({
                id: set.slug,
                name: set.name,
                nameZh: "",
                cardCount: set.count
              })),
              total: providerSets.total
            });
            await writeTcgLookupCache(env, cacheKey, sets);
          }
          return jsonResponse(sets, 200, origin, { "cache-control": "private, no-store" });
        }

        const result = await env.DB.prepare(
          "SELECT set_id AS id, MAX(set_name) AS name, MAX(set_name_zh) AS name_zh, COUNT(*) AS card_count FROM cards GROUP BY set_id ORDER BY name COLLATE NOCASE"
        ).all<{ id: string; name: string; name_zh: string; card_count: number }>();
        return jsonResponse(CardSetListResponseSchema.parse({
          sets: result.results.map((set) => ({
            id: set.id,
            name: set.name,
            nameZh: set.name_zh,
            cardCount: set.card_count
          })),
          total: result.results.length
        }), 200, origin, { "cache-control": "public, max-age=300" });
      }

      if (url.pathname === "/api/catalog" && request.method === "GET") {
        const result = await env.DB.prepare(
          "SELECT * FROM cards WHERE image IS NOT NULL AND image != '' ORDER BY COALESCE(NULLIF(name_zh, ''), name_ja, name) COLLATE NOCASE, id"
        ).all<D1Card>();
        return jsonResponse(CardListResponseSchema.parse({
          cards: result.results.map(cardFromRow),
          total: result.results.length
        }), 200, origin, { "cache-control": "no-store" });
      }

      if (url.pathname === "/api/cards" && request.method === "GET") {
        const query = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
        const set = (url.searchParams.get("set") ?? "").trim().slice(0, 50);
        const sort = url.searchParams.get("sort") ?? "name";
        const requestedLimit = Number(url.searchParams.get("limit") ?? 80);
        const requestedOffset = Number(url.searchParams.get("offset") ?? 0);
        if (sort !== "name" && sort !== "price_desc") {
          return jsonResponse({ error: "sort 必須是 name 或 price_desc。" }, 400, origin);
        }
        if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > 100) {
            return jsonResponse({ error: "limit 必須是介於 1 到 100 的整數。" }, 400, origin);
        }
        if (!Number.isInteger(requestedOffset) || requestedOffset < 0 || requestedOffset > 1000000) {
            return jsonResponse({ error: "offset 必須是介於 0 到 1000000 的整數。" }, 400, origin);
        }

        const conditions: string[] = [];
        const bindings: (string | number)[] = [];
        if (query) {
          conditions.push("(name LIKE ? COLLATE NOCASE OR name_ja LIKE ? OR name_zh LIKE ? OR set_name LIKE ? COLLATE NOCASE OR set_name_zh LIKE ? OR rarity LIKE ? COLLATE NOCASE OR id LIKE ? COLLATE NOCASE)");
          const pattern = `%${query}%`;
          bindings.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
        }
        if (set) {
          conditions.push("(set_id = ? COLLATE NOCASE OR set_name LIKE ? COLLATE NOCASE OR set_name_zh LIKE ?)");
          bindings.push(set, `%${set}%`, `%${set}%`);
        }
        if (sort === "price_desc") {
          conditions.push("market_price IS NOT NULL");
          conditions.push(env.TCG_API_KEY ? "source = ?" : "source LIKE ?");
          bindings.push(env.TCG_API_KEY ? "TCG Price Lookup / TCGplayer" : "TCGdex%");
          const where = `WHERE ${conditions.join(" AND ")}`;
          const count = await env.DB.prepare(
            `SELECT COUNT(*) AS total FROM cards ${where}`
          ).bind(...bindings).first<{ total: number }>();
          const result = await env.DB.prepare(
            `SELECT * FROM cards ${where} ORDER BY market_price DESC, id LIMIT ? OFFSET ?`
          ).bind(...bindings, requestedLimit, requestedOffset).all<D1Card>();
          return jsonResponse({
            cards: result.results.map(cardFromRow),
            total: count?.total ?? 0
          }, 200, origin, { "cache-control": "private, no-store" });
        }

        if (env.TCG_API_KEY) {
          const game = env.TCG_LOOKUP_GAME ?? "pokemon-jp";
          const cacheKey = `cards:${game}:${set.toLowerCase()}:${query.toLowerCase()}:${requestedLimit}:${requestedOffset}`;
          const cached = await readTcgLookupCache(env, cacheKey, 60 * 60 * 1000);
          let result: CardListResponse;
          if (cached) {
            result = CardListResponseSchema.parse(cached);
          } else {
            const params = new URLSearchParams({
              game,
              limit: String(requestedLimit),
              offset: String(requestedOffset)
            });
            if (query) params.set("q", query);
            if (set) params.set("set", set);
            const providerResponse = TcgLookupSearchResponseSchema.parse(
              await fetchTcgLookup(env, `/cards/search?${params}`)
            );
            result = CardListResponseSchema.parse({
              cards: providerResponse.data.map(normalizeTcgLookupCard),
              total: providerResponse.total
            });
            await writeTcgLookupCache(env, cacheKey, result);
          }
          await persistTcgLookupCards(env, result.cards);
          return jsonResponse(result, 200, origin, { "cache-control": "private, no-store" });
        }

        const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
        const count = await env.DB.prepare(`SELECT COUNT(*) AS total FROM cards ${where}`)
          .bind(...bindings)
          .first<{ total: number }>();
        const result = await env.DB.prepare(
          `SELECT * FROM cards ${where} ORDER BY COALESCE(NULLIF(name_zh, ''), name_ja, name) COLLATE NOCASE, id LIMIT ? OFFSET ?`
        ).bind(...bindings, requestedLimit, requestedOffset).all<D1Card>();

        return jsonResponse({
          cards: result.results.map(cardFromRow),
          total: count?.total ?? 0
        }, 200, origin, { "cache-control": "public, max-age=60" });
      }

      const cardPath = url.pathname.match(/^\/api\/cards\/([^/]+)$/);
      if (cardPath && request.method === "GET") {
        const id = decodeURIComponent(cardPath[1]);
        let row = await env.DB.prepare("SELECT * FROM cards WHERE id = ?").bind(id).first<D1Card>();
        if (!row && env.TCG_API_KEY && /^[\da-f-]{36}$/i.test(id)) {
          const cacheKey = `card:${id}`;
          const cached = await readTcgLookupCache(env, cacheKey, 60 * 60 * 1000);
          let card: Card;
          if (cached) {
            card = CardSchema.parse(cached);
          } else {
            const providerCard = TcgLookupCardSchema.parse(
              await fetchTcgLookup(env, `/cards/${encodeURIComponent(id)}`)
            );
            card = normalizeTcgLookupCard(providerCard);
            await writeTcgLookupCache(env, cacheKey, card);
          }
          await persistTcgLookupCards(env, [card]);
          row = await env.DB.prepare("SELECT * FROM cards WHERE id = ?").bind(id).first<D1Card>();
        }
        if (!row) return jsonResponse({ error: "找不到這張卡牌。" }, 404, origin);
        const includeDetails = url.searchParams.get("details") !== "0";
        const card = includeDetails && !row.details_json && !row.source.startsWith("TCG Price Lookup")
          ? await fetchLocalizedCardDetails(env, row)
          : cardFromRow(row);
        return jsonResponse(card, 200, origin, { "cache-control": "public, max-age=60" });
      }

      const historyPath = url.pathname.match(/^\/api\/cards\/([^/]+)\/history$/);
      if (historyPath && request.method === "GET") {
        const cardId = decodeURIComponent(historyPath[1]);
        const exists = await env.DB.prepare("SELECT id FROM cards WHERE id = ?")
          .bind(cardId).first<{ id: string }>();
        if (!exists) return jsonResponse({ error: "找不到這張卡牌。" }, 404, origin);

        const days = Number(url.searchParams.get("days") ?? 30);
        if (!Number.isInteger(days) || days < 1 || days > 365) {
          return jsonResponse({ error: "days 必須是介於 1 到 365 的整數。" }, 400, origin);
        }
        const result = await env.DB.prepare(
          "SELECT observed_at, price, currency, language, condition FROM price_history WHERE card_id = ? AND observed_at >= datetime('now', ?) ORDER BY observed_at ASC"
        ).bind(cardId, `-${days} days`).all<D1History>();
        const history: PricePoint[] = result.results.map((row) => PricePointSchema.parse({
          date: row.observed_at,
          price: row.price,
          currency: row.currency,
          language: row.language,
          condition: row.condition
        }));
        return jsonResponse(HistoryResponseSchema.parse({ cardId, history }), 200, origin, {
          "cache-control": "public, max-age=300"
        });
      }

      if (url.pathname === "/api/exchange-rates" && request.method === "GET") {
        const rates = await readExchangeRates(env);
        if (!rates) return jsonResponse({ error: "目前沒有可用的匯率資料。" }, 503, origin);
        return jsonResponse(rates, 200, origin, { "cache-control": "public, max-age=300" });
      }

      if (url.pathname === "/api/valuation" && request.method === "POST") {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ error: "請求內容必須是有效的 JSON。" }, 400, origin);
        }
        const parsed = ValuationInputSchema.safeParse(body);
        if (!parsed.success) {
          return jsonResponse({ error: "估價資料格式錯誤。", details: parsed.error.flatten() }, 400, origin);
        }

        const cardIds = [...new Set(parsed.data.items.map((item) => item.cardId))];
        const placeholders = cardIds.map(() => "?").join(", ");
        const result = await env.DB.prepare(
          `SELECT * FROM cards WHERE id IN (${placeholders})`
        ).bind(...cardIds).all<D1Card>();
        if (result.results.length !== cardIds.length) {
          return jsonResponse({ error: "收藏清單包含不存在的卡牌。" }, 404, origin);
        }

        let rates: ExchangeRates | undefined;
        if (parsed.data.currency !== "EUR") {
          rates = await readExchangeRates(env) ?? undefined;
          if (!rates) return jsonResponse({ error: "目前沒有可用的匯率資料。" }, 503, origin);
        }
        const cards = new Map(result.results.map((row) => {
          const card = cardFromRow(row);
          return [card.id, card] as const;
        }));
        const today = new Date().toISOString().slice(0, 10);
        const previousResult = await env.DB.prepare(
          `SELECT history.card_id, history.price FROM price_history AS history
           JOIN (
             SELECT card_id, MAX(snapshot_date) AS snapshot_date
             FROM price_history
             WHERE card_id IN (${placeholders}) AND snapshot_date < ?
             GROUP BY card_id
           ) AS previous
           ON previous.card_id = history.card_id AND previous.snapshot_date = history.snapshot_date
           WHERE history.condition = 'unknown'`
        ).bind(...cardIds, today).all<{ card_id: string; price: number }>();
        const previousPrices = new Map(previousResult.results.map((row) => [row.card_id, row.price]));
        return jsonResponse(CollectionValuationSchema.parse(calculateCollectionValue(
          parsed.data.items,
          cards,
          parsed.data.currency,
          rates,
          previousPrices
        )), 200, origin);
      }

      if (url.pathname === "/api/alerts" && request.method === "POST") {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ error: "請求內容必須是有效的 JSON。" }, 400, origin);
        }
        const parsed = AlertInputSchema.safeParse(body);
        if (!parsed.success) {
          return jsonResponse({ error: "價格提醒資料格式錯誤。", details: parsed.error.flatten() }, 400, origin);
        }
        const card = await env.DB.prepare("SELECT id FROM cards WHERE id = ?")
          .bind(parsed.data.cardId).first<{ id: string }>();
        if (!card) return jsonResponse({ error: "找不到這張卡牌。" }, 404, origin);

        const id = crypto.randomUUID();
        const createdAt = new Date().toISOString();
        await env.DB.prepare(
          "INSERT INTO price_alerts (id, email, card_id, target_price, currency, created_at) VALUES (?, ?, ?, ?, ?, ?)"
        ).bind(id, parsed.data.email, parsed.data.cardId, parsed.data.targetPrice, parsed.data.currency, createdAt).run();
        return jsonResponse(AlertSchema.parse({
          ...parsed.data,
          id,
          createdAt,
          triggeredAt: null
        }), 201, origin);
      }

      if (url.pathname === "/api/openapi.json" && request.method === "GET") {
        return jsonResponse(openApiDocument, 200, origin, {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "public, max-age=3600"
        });
      }

      return jsonResponse({ error: "找不到此 API 路徑。" }, 404, origin);
    } catch (error) {
      if (error instanceof TcgLookupApiError) {
        const status = error.status === 401
          ? 502
          : error.status === 429 || error.status === 403 || error.status === 404
            ? error.status
            : 502;
        const headers = error.retryAfter ? { "retry-after": error.retryAfter } : undefined;
        console.error(`TCG Price Lookup API 回應 HTTP ${error.status}。`);
        return jsonResponse({
          error: error.status === 401
            ? "TCG Price Lookup API 金鑰無效或已撤銷，請檢查 apps/worker/.dev.vars。"
            : error.status === 429
              ? "TCG Price Lookup API 請求過於頻繁或已達今日額度，請稍後再試。"
              : error.status === 403
                ? "目前 API 方案不支援此資料。"
                : error.status === 404
                  ? "找不到此卡牌或系列。"
                  : "TCG Price Lookup API 暫時無法提供資料。"
        }, status, origin, headers);
      }
      console.error("Cardex API 請求失敗。", error);
      return jsonResponse({ error: "伺服器內部錯誤。" }, 500, origin);
    }
  },

  async scheduled(controller: ScheduledController, env: Env, context: ExecutionContext): Promise<void> {
    if (controller.cron === "0 2 * * *") {
      context.waitUntil(refreshExchangeRates(env));
      return;
    }
    const jobs: Promise<void>[] = [];
    if (!env.TCG_API_KEY) {
      jobs.push(new Date(controller.scheduledTime).getUTCMinutes() % 5 === 0
        ? runScheduledSync(env)
        : refreshCatalog(env));
    }
    if (jobs.length > 0) context.waitUntil(Promise.all(jobs));
  }
} satisfies ExportedHandler<Env>;

async function runScheduledSync(env: Env): Promise<void> {
  await Promise.all([
    refreshCatalog(env),
    refreshPrices(env)
  ]);
}

async function refreshPrices(env: Env): Promise<void> {
  const lang = env.TCGDEX_LANGUAGE ?? "ja";
  const limit = integerSetting(env.TCGDEX_PRICE_SYNC_LIMIT, 25, 1, 50, "TCGDEX_PRICE_SYNC_LIMIT");
  const cursorState = await env.DB.prepare("SELECT value FROM sync_state WHERE key = 'price_cursor'")
    .first<{ value: string }>();
  const cursor = cursorState?.value ?? "";
  let result = await env.DB.prepare(
    "SELECT id FROM cards WHERE id > ? ORDER BY id LIMIT ?"
  ).bind(cursor, limit).all<{ id: string }>();
  if (result.results.length === 0 && cursor) {
    result = await env.DB.prepare("SELECT id FROM cards ORDER BY id LIMIT ?")
      .bind(limit).all<{ id: string }>();
  }
  if (result.results.length === 0) return;

  const errors: string[] = [];
  const responses = await Promise.all(result.results.map(async ({ id }) => {
    try {
      const response = await fetch(
        `https://api.tcgdex.net/v2/${encodeURIComponent(lang)}/cards/${encodeURIComponent(id)}`,
        { headers: { accept: "application/json" }, signal: AbortSignal.timeout(10000) }
      );
      if (!response.ok) throw new Error(`TCGdex 回應 HTTP ${response.status}。`);
      const card = TcgDexCardSchema.parse(await response.json());
      const price = card.pricing?.cardmarket?.avg
        ?? card.pricing?.cardmarket?.trend
        ?? card.pricing?.cardmarket?.low
        ?? null;
      const record = price === null ? null : NormalizedPriceRecordSchema.parse({
        cardId: id,
        price,
        currency: "EUR",
        source: "TCGdex / Cardmarket",
        observedAt: new Date().toISOString(),
        language: lang,
        condition: "unknown"
      });
      return { id, card, record };
    } catch (error) {
      errors.push(`${id}: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  }));

  const now = new Date().toISOString();
  const statements = responses.flatMap((entry) => {
    if (!entry) return [];
    const { id, card, record } = entry;
    const update = env.DB.prepare(
      "UPDATE cards SET name_ja = ?, set_id = ?, set_name = ?, rarity = ?, image = COALESCE(?, image), market_price = COALESCE(?, market_price), currency = ?, source = ?, updated_at = COALESCE(?, updated_at) WHERE id = ?"
    ).bind(
      card.name,
      card.set?.id ?? "",
      card.set?.name ?? "",
      card.rarity ?? "",
      card.image ?? null,
      record?.price ?? null,
      "EUR",
      "TCGdex / Cardmarket",
      record === null ? null : now,
      id
    );
    if (!record) return [update];
    return [
      update,
      env.DB.prepare(
        "INSERT INTO price_history (card_id, price, currency, source, observed_at, language, condition, snapshot_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(card_id, source, snapshot_date, language, condition) DO NOTHING"
      ).bind(
        record.cardId,
        record.price,
        record.currency,
        record.source,
        record.observedAt,
        record.language,
        record.condition,
        record.observedAt.slice(0, 10)
      )
    ];
  });

  if (statements.length > 0) await env.DB.batch(statements);
  await env.DB.prepare(
    "INSERT INTO sync_state (key, value, updated_at) VALUES ('price_cursor', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
  ).bind(result.results[result.results.length - 1].id, now).run();

  const succeeded = responses.filter((entry) => entry !== null && entry.record !== null).length;
  if (succeeded > 0) await triggerDueAlerts(env);
  if (errors.length > 0) {
    console.error(`TCGdex 價格更新 ${succeeded}/${result.results.length} 張；失敗明細：`, errors);
    throw new Error(`TCGdex 有 ${errors.length} 張卡牌價格更新失敗。`);
  }
  console.log(`TCGdex 已更新 ${succeeded}/${result.results.length} 張卡牌價格。`);
}

async function refreshExchangeRates(env: Env): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  const lastSync = await env.DB.prepare(
    "SELECT value FROM sync_state WHERE key = 'exchange_rates_date'"
  ).first<{ value: string }>();
  if (lastSync?.value === today) return;

  const endpoint = env.EXCHANGE_RATE_API_URL ?? "https://open.er-api.com/v6/latest/EUR";
  const response = await fetch(endpoint, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error(`匯率服務回應 HTTP ${response.status}。`);
  const providerData = ExchangeRateProviderSchema.parse(await response.json());
  if (providerData.base_code !== "EUR") throw new Error("匯率服務必須回傳 EUR 基準匯率。");

  const rates: Partial<Record<Currency, number>> = { EUR: 1 };
  for (const currency of supportedCurrencies) {
    const value = providerData.rates[currency];
    if (value !== undefined) rates[currency] = value;
  }
  for (const currency of supportedCurrencies) {
    if (rates[currency] === undefined) throw new Error(`匯率服務缺少 ${currency} 匯率。`);
  }
  const updatedAt = new Date(providerData.time_last_update_unix * 1000).toISOString();
  const fetchedAt = new Date().toISOString();
  const validatedRates = ExchangeRatesSchema.parse({
    base: "EUR",
    rates,
    updatedAt,
    source: new URL(endpoint).hostname
  });
  await env.DB.prepare(
    "INSERT INTO exchange_rates (id, base_currency, rates_json, source, updated_at) VALUES (1, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET base_currency = excluded.base_currency, rates_json = excluded.rates_json, source = excluded.source, updated_at = excluded.updated_at"
  ).bind(
    validatedRates.base,
    JSON.stringify(validatedRates.rates),
    validatedRates.source,
    validatedRates.updatedAt
  ).run();
  await env.DB.prepare(
    "INSERT INTO sync_state (key, value, updated_at) VALUES ('exchange_rates_date', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
  ).bind(today, fetchedAt).run();
}

async function readExchangeRates(env: Env): Promise<ExchangeRates | null> {
  const row = await env.DB.prepare(
    "SELECT base_currency, rates_json, source, updated_at FROM exchange_rates WHERE id = 1"
  ).first<D1ExchangeRates>();
  if (!row) return null;
  const rates = ExchangeRatesSchema.parse({
    base: row.base_currency,
    rates: JSON.parse(row.rates_json),
    source: row.source,
    updatedAt: row.updated_at
  });
  const age = Date.now() - Date.parse(rates.updatedAt);
  if (age < -5 * 60 * 1000 || age > 48 * 60 * 60 * 1000) return null;
  return rates;
}

async function refreshCatalog(env: Env): Promise<void> {
  const lang = env.TCGDEX_LANGUAGE ?? "ja";
  const translationLang = env.TCGDEX_TRANSLATION_LANGUAGE ?? "zh-tw";
  const configuredSets = (env.TCGDEX_SET_IDS ?? "all").trim();
  const signature = `${lang}:${translationLang}:${configuredSets}`;
  const saved = await env.DB.prepare("SELECT value FROM sync_state WHERE key = 'catalog_queue'")
    .first<{ value: string }>();
  let queue: z.infer<typeof CatalogQueueSchema> | null = null;
  if (saved) {
    const parsed = CatalogQueueSchema.safeParse(JSON.parse(saved.value));
    if (!parsed.success) throw new Error("已儲存的圖鑑同步狀態無效。");
    if (parsed.data.signature === signature) queue = parsed.data;
  }

  if (queue && queue.cursor >= queue.setIds.length && queue.completedAt) {
    const lastCompleted = Date.parse(queue.completedAt);
    if (Number.isFinite(lastCompleted) && Date.now() - lastCompleted < 24 * 60 * 60 * 1000) return;
    queue = null;
  }

  if (!queue) {
    let setIds: string[];
    let translatedSetIds: string[] = [];
    if (configuredSets.toLowerCase() === "all") {
      const [japaneseSets, localizedSets] = await Promise.all([
        fetchSetIndex(lang),
        lang === translationLang ? Promise.resolve([]) : fetchSetIndex(translationLang).catch((error: unknown) => {
          console.warn(`TCGdex ${translationLang} 系列索引無法使用；將保留來源系列名稱。`, error);
          return [];
        })
      ]);
      setIds = japaneseSets.map((set) => set.id).reverse();
      if (setIds.includes("SV2a")) {
        setIds = ["SV2a", ...setIds.filter((setId) => setId !== "SV2a")];
      }
      translatedSetIds = localizedSets.map((set) => set.id);
    } else {
      setIds = configuredSets.split(",").map((id) => id.trim());
      if (setIds.some((id) => !/^[A-Za-z0-9-]{1,32}$/.test(id))) {
        throw new Error("TCGDEX_SET_IDS 必須是 'all' 或有效的逗號分隔系列 ID 清單。");
      }
      if (lang !== translationLang) {
        try {
          translatedSetIds = (await fetchSetIndex(translationLang)).map((set) => set.id);
        } catch (error) {
          console.warn(`TCGdex ${translationLang} 系列索引無法使用；將保留來源系列名稱。`, error);
        }
      }
    }
    queue = {
      signature,
      setIds: [...new Set(setIds)],
      translatedSetIds,
      cursor: 0,
      completedAt: null
    };
  }

  const batchSize = integerSetting(env.TCGDEX_SET_BATCH_SIZE, 4, 1, 8, "TCGDEX_SET_BATCH_SIZE");
  const end = Math.min(queue.cursor + batchSize, queue.setIds.length);
  for (let index = queue.cursor; index < end; index += 1) {
    await synchronizeSet(env, queue.setIds[index], lang, translationLang, queue.translatedSetIds);
    queue.cursor = index + 1;
    console.log(`TCGdex 已同步系列 ${queue.setIds[index]}（${queue.cursor}/${queue.setIds.length}）。`);
  }
  if (queue.cursor >= queue.setIds.length) queue.completedAt = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO sync_state (key, value, updated_at) VALUES ('catalog_queue', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
  ).bind(JSON.stringify(queue), new Date().toISOString()).run();
}

async function fetchSetIndex(language: string): Promise<z.infer<typeof TcgDexSetIndexSchema>> {
  const response = await fetch(
    `https://api.tcgdex.net/v2/${encodeURIComponent(language)}/sets`,
    { headers: { accept: "application/json" }, signal: AbortSignal.timeout(10000) }
  );
  if (!response.ok) throw new Error(`TCGdex ${language} 系列索引回應 HTTP ${response.status}。`);
  return TcgDexSetIndexSchema.parse(await response.json());
}

async function synchronizeSet(
  env: Env,
  setId: string,
  lang: string,
  translationLang: string,
  translatedSetIds: string[]
): Promise<void> {
  const response = await fetch(
    `https://api.tcgdex.net/v2/${encodeURIComponent(lang)}/sets/${encodeURIComponent(setId)}`,
    { headers: { accept: "application/json" }, signal: AbortSignal.timeout(10000) }
  );
  if (!response.ok) throw new Error(`TCGdex 系列 ${setId} 回應 HTTP ${response.status}。`);
  const set = TcgDexSetSchema.parse(await response.json());
  let localizedSet: z.infer<typeof TcgDexSetSchema> | null = null;
  if (translatedSetIds.includes(setId) && lang !== translationLang) {
    const localizedResponse = await fetch(
      `https://api.tcgdex.net/v2/${encodeURIComponent(translationLang)}/sets/${encodeURIComponent(setId)}`,
      { headers: { accept: "application/json" }, signal: AbortSignal.timeout(10000) }
    );
    if (localizedResponse.ok) {
      localizedSet = TcgDexSetSchema.parse(await localizedResponse.json());
    } else {
      console.warn(`TCGdex ${translationLang} 系列 ${setId} 回應 HTTP ${localizedResponse.status}；改用來源原名。`);
    }
  }
  const localizedCards = new Map(localizedSet?.cards.map((card) => [card.id, card]) ?? []);
  const statements = set.cards.flatMap((card) => {
    const localizedCard = localizedCards.get(card.id);
    const image = resolveTcgDexCardImage(card.image, localizedCard?.image);
    if (!image) return [];
    return [env.DB.prepare(
      "INSERT INTO cards (id, name, name_ja, name_zh, set_id, set_name, set_name_zh, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name_ja = excluded.name_ja, name_zh = CASE WHEN excluded.name_zh = '' THEN cards.name_zh ELSE excluded.name_zh END, set_id = excluded.set_id, set_name = excluded.set_name, set_name_zh = CASE WHEN excluded.set_name_zh = '' THEN cards.set_name_zh ELSE excluded.set_name_zh END, image = COALESCE(excluded.image, cards.image)"
    ).bind(
      card.id,
      localizedCard?.name ?? card.name,
      card.name,
      localizedCard?.name ?? "",
      set.id,
      set.name,
      localizedSet?.name ?? "",
      image
    )];
  });
  for (let offset = 0; offset < statements.length; offset += 100) {
    await env.DB.batch(statements.slice(offset, offset + 100));
  }
}

async function fetchLocalizedCardDetails(env: Env, row: D1Card): Promise<Card> {
  const translationLang = env.TCGDEX_TRANSLATION_LANGUAGE ?? "zh-tw";
  const japaneseLang = env.TCGDEX_LANGUAGE ?? "ja";
  let language = translationLang;
  let response = await fetch(
    `https://api.tcgdex.net/v2/${encodeURIComponent(language)}/cards/${encodeURIComponent(row.id)}`,
    { headers: { accept: "application/json" }, signal: AbortSignal.timeout(10000) }
  );
  if (response.status === 404 && language !== japaneseLang) {
    language = japaneseLang;
    response = await fetch(
      `https://api.tcgdex.net/v2/${encodeURIComponent(language)}/cards/${encodeURIComponent(row.id)}`,
      { headers: { accept: "application/json" }, signal: AbortSignal.timeout(10000) }
    );
  }
  if (!response.ok) throw new Error(`TCGdex 卡牌 ${row.id} 回應 HTTP ${response.status}。`);
  const sourceCard = TcgDexCardSchema.parse(await response.json());
  const details = CardDetailsSchema.parse(sourceCard);
  const translatedName = language === translationLang ? sourceCard.name : row.name_zh;
  const updatedRow: D1Card = {
    ...row,
    name_zh: translatedName || row.name_zh,
    rarity: sourceCard.rarity ?? row.rarity,
    image: sourceCard.image ?? row.image,
    details_json: JSON.stringify(details),
    details_language: language === "ja" ? "ja" : "zh-tw"
  };
  await env.DB.prepare(
    "UPDATE cards SET name_zh = CASE WHEN ? = '' THEN name_zh ELSE ? END, rarity = ?, image = COALESCE(?, image), details_json = ?, details_language = ? WHERE id = ?"
  ).bind(
    translatedName,
    translatedName,
    sourceCard.rarity ?? row.rarity,
    sourceCard.image ?? null,
    JSON.stringify(details),
    updatedRow.details_language,
    row.id
  ).run();
  return cardFromRow(updatedRow);
}

function integerSetting(
  raw: string | undefined,
  fallback: number,
  minimum: number,
  maximum: number,
  name: string
): number {
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} 必須是介於 ${minimum} 到 ${maximum} 的整數。`);
  }
  return value;
}

async function triggerDueAlerts(env: Env): Promise<void> {
  const result = await env.DB.prepare(
    "SELECT a.id, a.email, a.card_id, a.target_price, a.currency, c.market_price AS current_price, c.currency AS card_currency FROM price_alerts a JOIN cards c ON c.id = a.card_id WHERE a.triggered_at IS NULL AND c.market_price IS NOT NULL"
  ).all<{
    id: string;
    email: string;
    card_id: string;
    target_price: number;
    currency: string;
    current_price: number;
    card_currency: string;
  }>();

  const rates = await readExchangeRates(env);
  const eligible = result.results.filter((alert) => {
    const targetCurrency = CurrencySchema.safeParse(alert.currency);
    const currentCurrency = CurrencySchema.safeParse(alert.card_currency);
    if (!targetCurrency.success || !currentCurrency.success) return false;
    if (targetCurrency.data === currentCurrency.data) return alert.current_price <= alert.target_price;
    if (!rates) return false;
    return convertCurrency(
      alert.current_price,
      currentCurrency.data,
      targetCurrency.data,
      rates
    ) <= alert.target_price;
  });
  const discordWebhook = Boolean(env.DISCORD_WEBHOOK_URL);
  const webhookUrl = env.DISCORD_WEBHOOK_URL ?? env.ALERT_WEBHOOK_URL;
  if (!webhookUrl || eligible.length === 0) return;

  for (const alert of eligible) {
    const payload = discordWebhook
      ? {
          content: `Cardex 降價提醒：${alert.card_id} 現價 ${alert.current_price} ${alert.currency}，已低於目標 ${alert.target_price} ${alert.currency}。`,
          allowed_mentions: { parse: [] }
        }
      : {
          event: "price_alert.triggered",
          email: alert.email,
          cardId: alert.card_id,
          currentPrice: alert.current_price,
          targetPrice: alert.target_price,
          currency: alert.currency
        };
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (!response.ok) {
      throw new Error(`價格提醒 webhook 回應 HTTP ${response.status}。`);
    }
    await env.DB.prepare("UPDATE price_alerts SET triggered_at = ? WHERE id = ? AND triggered_at IS NULL")
      .bind(new Date().toISOString(), alert.id).run();
  }
}

const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "Cardex 寶可夢卡牌價格 API",
    version: "1.0.0",
    description: "搜尋日本寶可夢卡牌、瀏覽 Cardmarket 行情紀錄並建立降價提醒。"
  },
  servers: [{ url: "/" }],
  paths: {
    "/api/health": {
      get: { summary: "檢查 API 狀態", responses: { "200": { description: "API 可正常使用。" } } }
    },
    "/api/sets": {
      get: {
        summary: "列出已同步的卡牌系列",
        responses: { "200": { description: "系列名稱與卡牌數量。" } }
      }
    },
    "/api/cards": {
      get: {
        summary: "搜尋繁體中文與日文卡牌圖鑑",
        parameters: [
          { name: "q", in: "query", schema: { type: "string" } },
          { name: "set", in: "query", schema: { type: "string" } },
          { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 80 } },
          { name: "offset", in: "query", schema: { type: "integer", minimum: 0, maximum: 1000000, default: 0 } }
        ],
        responses: {
          "200": { description: "通過資料驗證的卡牌清單。" },
          "400": { description: "查詢參數無效。" }
        }
      }
    },
    "/api/cards/{cardId}": {
      get: {
        summary: "取得卡牌資料與詳細資訊",
        description: "首次請求時會快取可取得的繁體中文卡牌名稱、招式與特性；沒有翻譯時使用來源原始資料。",
        parameters: [
          { name: "cardId", in: "path", required: true, schema: { type: "string" } },
          { name: "details", in: "query", description: "設為 0 時略過詳細資料下載。", schema: { type: "string", enum: ["0", "1"] } }
        ],
        responses: { "200": { description: "卡牌資料；包含繁體中文招式與特性（若有）。" }, "404": { description: "找不到卡牌。" } }
      }
    },
    "/api/cards/{cardId}/history": {
      get: {
        summary: "取得歷史市場價格",
        parameters: [
          { name: "cardId", in: "path", required: true, schema: { type: "string" } },
          { name: "days", in: "query", schema: { type: "integer", minimum: 1, maximum: 365, default: 30 } }
        ],
        responses: { "200": { description: "通過資料驗證的歷史價格紀錄。" } }
      }
    },
    "/api/exchange-rates": {
      get: {
        summary: "取得最近同步的 EUR 基準匯率",
        responses: {
          "200": { description: "含來源與更新時間的支援幣別匯率。" },
          "503": { description: "尚無可用匯率資料。" }
        }
      }
    },
    "/api/valuation": {
      post: {
        summary: "估算收藏清單的市場總值",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["items"],
                properties: {
                  currency: { type: "string", enum: ["EUR", "USD", "JPY", "TWD"], default: "EUR" },
                  items: {
                    type: "array",
                    minItems: 1,
                    maxItems: 100,
                    items: {
                      type: "object",
                      required: ["cardId", "quantity"],
                      properties: {
                        cardId: { type: "string", minLength: 1 },
                        quantity: { type: "integer", minimum: 1, maximum: 999 }
                      }
                    }
                  }
                }
              }
            }
          }
        },
        responses: {
          "200": { description: "收藏總值、估值幣別與已定價張數。" },
          "400": { description: "收藏清單或幣別無效。" },
          "404": { description: "清單中有不存在的卡牌。" },
          "503": { description: "目標幣別缺少匯率資料。" }
        }
      }
    },
    "/api/alerts": {
      post: {
        summary: "建立市場價格提醒",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "cardId", "targetPrice", "currency"],
                properties: {
                  email: { type: "string", format: "email" },
                  cardId: { type: "string" },
                  targetPrice: { type: "number", exclusiveMinimum: 0 },
                  currency: { type: "string", enum: ["EUR"] }
                }
              }
            }
          }
        },
        responses: { "201": { description: "價格提醒已建立。" }, "400": { description: "價格提醒資料無效。" } }
      }
    }
  }
};
