import { describe, expect, it } from "vitest";
import {
  calculateCollectionValue,
  calculatePriceChange,
  CardDetailsSchema,
  CardSchema,
  convertCurrency,
  NormalizedPriceRecordSchema,
  normalizeTcgLookupCard,
  type Card,
  type ExchangeRates
} from "./index.js";

const exchangeRates: ExchangeRates = {
  base: "EUR",
  rates: { EUR: 1, USD: 1.1, JPY: 160, TWD: 35 },
  updatedAt: "2026-11-20T00:00:00.000Z",
  source: "test"
};

function card(id: string, marketPrice: number | null): Card {
  return CardSchema.parse({
    id,
    name: id,
    marketPrice,
    currency: "EUR"
  });
}

describe("collection valuation", () => {
  it("validates localized card details and normalizes optional effect text", () => {
    const details = CardDetailsSchema.parse({
      category: "Pokemon",
      hp: 180,
      attacks: [{ name: "基因駭入", cost: ["Colorless"], effect: null }],
      abilities: [{ name: "重啟", effect: "抽牌" }],
      weaknesses: [{ type: "Darkness", value: "x2" }],
      variants: { holo: true, normal: false },
      legal: { standard: true, expanded: false },
      retreat: 0
    });

    expect(details.attacks[0].effect).toBe("");
    expect(details.abilities[0].type).toBe("");
    expect(details.weaknesses[0].value).toBe("x2");
    expect(details.variants.holo).toBe(true);
    expect(details.legal?.standard).toBe(true);
    expect(details.retreat).toBe(0);
  });

  it("multiplies quantities, skips unpriced cards, and converts the total", () => {
    const cards = new Map([
      ["mew", card("mew", 2)],
      ["pikachu", card("pikachu", 5)],
      ["unpriced", card("unpriced", null)]
    ]);

    const result = calculateCollectionValue([
      { cardId: "mew", quantity: 3 },
      { cardId: "pikachu", quantity: 2 },
      { cardId: "unpriced", quantity: 4 }
    ], cards, "TWD", exchangeRates, new Map([
      ["mew", 1.5],
      ["pikachu", 4]
    ]));

    expect(result.total).toBe(560);
    expect(result.previousTotal).toBe(437.5);
    expect(result.change).toBe(122.5);
    expect(result.changePercent).toBeCloseTo(28);
    expect(result.totalItems).toBe(9);
    expect(result.pricedItems).toBe(5);
    expect(result.currency).toBe("TWD");
  });

  it("converts through a common rate base and rejects missing rates", () => {
    expect(convertCurrency(1, "USD", "JPY", exchangeRates)).toBeCloseTo(160 / 1.1);
    expect(() => convertCurrency(1, "EUR", "JPY", {
      base: "EUR",
      rates: {},
      updatedAt: "2026-11-20T00:00:00.000Z",
      source: "test"
    })).toThrow("找不到有效的 EUR 兌 JPY 匯率。");
  });

  it("validates normalized prices and rejects impossible values", () => {
    const record = NormalizedPriceRecordSchema.parse({
      cardId: "SV2a-151",
      price: 1.46,
      currency: "EUR",
      source: "TCGdex / Cardmarket",
      observedAt: "2026-11-20T00:00:00.000Z",
      language: "ja",
      condition: "unknown"
    });

    expect(record.condition).toBe("unknown");
    expect(() => NormalizedPriceRecordSchema.parse({ ...record, price: Number.POSITIVE_INFINITY }))
      .toThrow();
    expect(() => NormalizedPriceRecordSchema.parse({ ...record, condition: "not-a-condition" }))
      .toThrow();
  });

  it("normalizes provider cards and keeps their TCGplayer currency", () => {
    const card = normalizeTcgLookupCard({
      id: "019535a1-d5d0-7c12-a3e8-b7f4c6d8e9a2",
      name: "Charizard ex",
      number: "006/197",
      rarity: "Double Rare",
      variant: "Standard",
      image_url: "https://cdn.example/card.jpg",
      updated_at: "2026-11-20T12:00:00Z",
      set: { id: "set-id", slug: "sv03", name: "Obsidian Flames" },
      game: { id: "game-id", slug: "pokemon-jp", name: "Pokemon Japan" },
      prices: {
        raw: {
          near_mint: { tcgplayer: { market: 48.97, low: 42.5 } }
        }
      }
    });

    expect(card.id).toBe("019535a1-d5d0-7c12-a3e8-b7f4c6d8e9a2");
    expect(card.marketPrice).toBe(48.97);
    expect(card.currency).toBe("USD");
    expect(card.nameJa).toBe("Charizard ex");
    expect(card.source).toBe("TCG Price Lookup / TCGplayer");
  });

  it("reports price percentage change and handles a zero starting price", () => {
    expect(calculatePriceChange(12, 10)).toEqual({ change: 2, changePercent: 20 });
    expect(calculatePriceChange(12, 0)).toEqual({ change: 12, changePercent: 0 });
    expect(() => calculatePriceChange(-1, 10)).toThrow("價格必須是有限且非負的數字。");
  });
});
