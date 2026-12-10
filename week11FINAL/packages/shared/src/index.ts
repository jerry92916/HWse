import { z } from "zod";

export const supportedCurrencies = ["EUR", "USD", "JPY", "TWD"] as const;
export const CurrencySchema = z.enum(supportedCurrencies);
export type Currency = z.infer<typeof CurrencySchema>;

export const CardLanguageSchema = z.enum(["ja", "zh-tw", "en", "unknown"]);
export type CardLanguage = z.infer<typeof CardLanguageSchema>;

export const CardConditionSchema = z.enum([
  "mint",
  "near_mint",
  "excellent",
  "good",
  "played",
  "poor",
  "unknown"
]);
export type CardCondition = z.infer<typeof CardConditionSchema>;

export const NormalizedPriceRecordSchema = z.object({
  cardId: z.string().min(1).max(64),
  price: z.number().finite().nonnegative().max(1_000_000),
  currency: CurrencySchema,
  source: z.string().min(1),
  observedAt: z.string().datetime(),
  language: CardLanguageSchema,
  condition: CardConditionSchema
});
export type NormalizedPriceRecord = z.infer<typeof NormalizedPriceRecordSchema>;

const CardAttackSchema = z.object({
  cost: z.array(z.string()).default([]),
  name: z.string(),
  damage: z.union([z.string(), z.number()]).nullable().optional(),
  effect: z.string().nullish().transform((value) => value ?? "")
});

const CardAbilitySchema = z.object({
  type: z.string().nullish().transform((value) => value ?? ""),
  name: z.string(),
  effect: z.string().nullish().transform((value) => value ?? "")
});

const CardMatchupSchema = z.object({
  type: z.string(),
  value: z.union([z.string(), z.number()]).nullish().transform((value) => String(value ?? ""))
});

export const CardDetailsSchema = z.object({
  category: z.string().nullish().transform((value) => value ?? ""),
  illustrator: z.string().nullish().transform((value) => value ?? ""),
  localId: z.string().nullish().transform((value) => value ?? ""),
  dexId: z.array(z.number()).default([]),
  hp: z.union([z.string(), z.number()]).nullable().optional(),
  types: z.array(z.string()).default([]),
  stage: z.string().nullish().transform((value) => value ?? ""),
  suffix: z.string().nullish().transform((value) => value ?? ""),
  regulationMark: z.string().nullish().transform((value) => value ?? ""),
  attacks: z.array(CardAttackSchema).default([]),
  abilities: z.array(CardAbilitySchema).default([]),
  weaknesses: z.array(CardMatchupSchema).default([]),
  resistances: z.array(CardMatchupSchema).default([]),
  retreat: z.number().nonnegative().nullable().optional(),
  variants: z.record(z.string(), z.boolean()).default({}),
  legal: z.object({
    standard: z.boolean().optional(),
    expanded: z.boolean().optional()
  }).nullable().optional()
});

export type CardDetails = z.infer<typeof CardDetailsSchema>;

export const CardSchema = z.object({
  id: z.string().min(1, "卡牌編號不可為空。"),
  name: z.string().min(1, "卡牌名稱不可為空。"),
  nameJa: z.string().default(""),
  nameZh: z.string().default(""),
  setName: z.string().default(""),
  setNameZh: z.string().default(""),
  setId: z.string().default(""),
  rarity: z.string().default(""),
  image: z.string().url().nullable().default(null),
  marketPrice: z.number().nonnegative().nullable(),
  currency: CurrencySchema.default("EUR"),
  source: z.string().default("TCGdex / Cardmarket"),
  updatedAt: z.string().nullable().default(null),
  details: CardDetailsSchema.nullable().default(null),
  detailsLanguage: z.enum(["zh-tw", "ja"]).nullable().default(null)
});

export type Card = z.infer<typeof CardSchema>;

const TcgLookupPlayerPriceSchema = z.object({
  market: z.number().finite().nonnegative().nullable().optional(),
  low: z.number().finite().nonnegative().nullable().optional(),
  mid: z.number().finite().nonnegative().nullable().optional(),
  high: z.number().finite().nonnegative().nullable().optional()
}).passthrough();

export const TcgLookupCardSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  number: z.string().nullable().optional(),
  rarity: z.string().nullable().optional(),
  variant: z.string().nullable().optional(),
  image_url: z.string().url().nullable().optional(),
  last_price_update: z.string().nullable().optional(),
  updated_at: z.string(),
  set: z.object({
    id: z.string(),
    slug: z.string().min(1),
    name: z.string()
  }).passthrough(),
  game: z.object({
    id: z.string(),
    slug: z.string(),
    name: z.string()
  }).passthrough(),
  prices: z.object({
    raw: z.record(z.string(), z.object({
      tcgplayer: TcgLookupPlayerPriceSchema.optional()
    }).passthrough()).optional()
  }).passthrough()
}).passthrough();

export type TcgLookupCard = z.infer<typeof TcgLookupCardSchema>;

export function normalizeTcgLookupCard(input: unknown): Card {
  const card = TcgLookupCardSchema.parse(input);
  return CardSchema.parse({
    id: card.id,
    name: card.name,
    nameJa: card.game.slug === "pokemon-jp" ? card.name : "",
    setName: card.set.name,
    setId: card.set.slug,
    rarity: card.rarity ?? "",
    image: card.image_url ?? null,
    marketPrice: card.prices.raw?.near_mint?.tcgplayer?.market ?? null,
    currency: "USD",
    source: "TCG Price Lookup / TCGplayer",
    updatedAt: card.last_price_update ?? card.updated_at,
    details: null,
    detailsLanguage: null
  });
}

export const CardSetSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  nameZh: z.string().default(""),
  cardCount: z.number().int().nonnegative()
});

export type CardSet = z.infer<typeof CardSetSchema>;

export const CardSetListResponseSchema = z.object({
  sets: z.array(CardSetSchema),
  total: z.number().int().nonnegative()
});

export type CardSetListResponse = z.infer<typeof CardSetListResponseSchema>;

export const PricePointSchema = z.object({
  date: z.string(),
  price: z.number().nonnegative(),
  currency: CurrencySchema.default("EUR"),
  language: CardLanguageSchema.default("unknown"),
  condition: CardConditionSchema.default("unknown")
});

export type PricePoint = z.infer<typeof PricePointSchema>;

export const AlertInputSchema = z.object({
  email: z.string().email("請輸入有效的電子郵件地址。").max(254, "電子郵件地址不可超過 254 個字元。"),
  cardId: z.string().min(1, "卡牌編號不可為空。").max(64, "卡牌編號不可超過 64 個字元。"),
  targetPrice: z.number().positive("目標價格必須大於 0。"),
  currency: z.literal("EUR")
});

export type AlertInput = z.infer<typeof AlertInputSchema>;

export const AlertSchema = AlertInputSchema.extend({
  id: z.string(),
  createdAt: z.string(),
  triggeredAt: z.string().nullable()
});

export type PriceAlert = z.infer<typeof AlertSchema>;

export const CollectionItemSchema = z.object({
  cardId: z.string().min(1, "卡牌編號不可為空。"),
  quantity: z.number().int("收藏數量必須是整數。").positive("收藏數量必須大於 0。").max(999, "收藏數量不可超過 999 張。")
});

export type CollectionItem = z.infer<typeof CollectionItemSchema>;

export const CardListResponseSchema = z.object({
  cards: z.array(CardSchema),
  total: z.number().int().nonnegative()
});

export type CardListResponse = z.infer<typeof CardListResponseSchema>;

export const HistoryResponseSchema = z.object({
  cardId: z.string(),
  history: z.array(PricePointSchema)
});

export type HistoryResponse = z.infer<typeof HistoryResponseSchema>;

const PositiveRateSchema = z.number().finite().positive().max(1_000_000);

export const ExchangeRatesSchema = z.object({
  base: CurrencySchema,
  rates: z.object({
    EUR: PositiveRateSchema.optional(),
    USD: PositiveRateSchema.optional(),
    JPY: PositiveRateSchema.optional(),
    TWD: PositiveRateSchema.optional()
  }),
  updatedAt: z.string().datetime(),
  source: z.string().min(1)
});

export type ExchangeRates = z.infer<typeof ExchangeRatesSchema>;

export const ValuationInputSchema = z.object({
  items: z.array(CollectionItemSchema).min(1).max(100),
  currency: CurrencySchema.default("EUR")
});

export type ValuationInput = z.infer<typeof ValuationInputSchema>;

export const CollectionValuationSchema = z.object({
  total: z.number().finite(),
  previousTotal: z.number().finite(),
  change: z.number().finite(),
  changePercent: z.number().finite(),
  pricedItems: z.number().int().nonnegative(),
  totalItems: z.number().int().nonnegative(),
  currency: CurrencySchema
});

export interface CollectionValuation {
  total: number;
  previousTotal: number;
  change: number;
  changePercent: number;
  pricedItems: number;
  totalItems: number;
  currency: Currency;
}

export function convertCurrency(
  amount: number,
  from: Currency,
  to: Currency,
  rates: ExchangeRates
): number {
  if (!Number.isFinite(amount)) {
    throw new RangeError("金額必須是有限數字。");
  }
  if (from === to) return amount;
  const fromRate = from === rates.base ? 1 : rates.rates[from];
  const toRate = to === rates.base ? 1 : rates.rates[to];
  if (fromRate === undefined || !Number.isFinite(fromRate) || fromRate <= 0) {
    throw new RangeError(`找不到有效的 ${rates.base} 兌 ${from} 匯率。`);
  }
  if (toRate === undefined || !Number.isFinite(toRate) || toRate <= 0) {
    throw new RangeError(`找不到有效的 ${rates.base} 兌 ${to} 匯率。`);
  }
  return (amount / fromRate) * toRate;
}

export function calculateCollectionValue(
  collection: readonly CollectionItem[],
  cards: ReadonlyMap<string, Card>,
  currency: Currency = "EUR",
  rates?: ExchangeRates,
  previousPrices: ReadonlyMap<string, number> = new Map()
): CollectionValuation {
  let total = 0;
  let previousTotal = 0;
  let pricedItems = 0;
  let totalItems = 0;

  for (const rawItem of collection) {
    const item = CollectionItemSchema.parse(rawItem);
    totalItems += item.quantity;
    const card = cards.get(item.cardId);
    if (!card || card.marketPrice === null) continue;

    let price = card.marketPrice;
    const rawPreviousPrice = previousPrices.get(item.cardId) ?? card.marketPrice;
    if (!Number.isFinite(rawPreviousPrice) || rawPreviousPrice < 0) {
      throw new RangeError(`卡牌 ${item.cardId} 的前次價格必須是有限且非負數字。`);
    }
    let previousPrice = rawPreviousPrice;

    if (card.currency !== currency) {
      if (!rates) {
        throw new RangeError("計算收藏估值時必須提供匯率。");
      }
      price = convertCurrency(price, card.currency, currency, rates);
      previousPrice = convertCurrency(previousPrice, card.currency, currency, rates);
    }

    total += price * item.quantity;
    previousTotal += previousPrice * item.quantity;
    pricedItems += item.quantity;
  }

  const change = total - previousTotal;
  return {
    total,
    previousTotal,
    change,
    changePercent: previousTotal === 0 ? 0 : (change / previousTotal) * 100,
    pricedItems,
    totalItems,
    currency
  };
}

export function calculatePriceChange(
  currentPrice: number,
  previousPrice: number
): { change: number; changePercent: number } {
  if (
    !Number.isFinite(currentPrice) ||
    !Number.isFinite(previousPrice) ||
    currentPrice < 0 ||
    previousPrice < 0
  ) {
    throw new RangeError("價格必須是有限且非負的數字。");
  }

  const change = currentPrice - previousPrice;
  return {
    change,
    changePercent: previousPrice === 0 ? 0 : (change / previousPrice) * 100
  };
}
