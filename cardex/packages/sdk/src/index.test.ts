import { describe, expect, it } from "vitest";
import { CardexClient } from "./index.js";

describe("CardexClient", () => {
  it("loads the complete card catalog", async () => {
    let requestUrl = "";
    const client = new CardexClient({
      baseUrl: "https://cards.example",
      fetch: async (input) => {
        requestUrl = String(input);
        return Response.json({
          cards: [{
            id: "SV2a-151",
            name: "Mew ex",
            setName: "Pokémon Card 151",
            setId: "SV2a",
            rarity: "Double Rare",
            image: null,
            marketPrice: 1.46,
            currency: "EUR",
            source: "TCGdex / Cardmarket",
            updatedAt: null
          }],
          total: 1
        });
      }
    });

    const result = await client.getCatalog();

    expect(new URL(requestUrl).pathname).toBe("/api/catalog");
    expect(result.cards[0].id).toBe("SV2a-151");
    expect(result.total).toBe(1);
  });

  it("loads the localized card-set index", async () => {
    let requestUrl = "";
    const client = new CardexClient({
      baseUrl: "https://cards.example",
      fetch: async (input) => {
        requestUrl = String(input);
        return Response.json({
          sets: [{ id: "SV2a", name: "Pokémon Card 151", nameZh: "寶可夢卡牌151", cardCount: 210 }],
          total: 1
        });
      }
    });

    const result = await client.listSets();

    expect(new URL(requestUrl).pathname).toBe("/api/sets");
    expect(result.sets[0].nameZh).toBe("寶可夢卡牌151");
    expect(result.total).toBe(1);
  });

  it("encodes search and pagination parameters and validates the response", async () => {
    let requestUrl = "";
    const fetcher: typeof fetch = async (input) => {
      requestUrl = String(input);
      return Response.json({
        cards: [{
          id: "SV2a-151",
          name: "Mew ex",
          setName: "Pokémon Card 151",
          setId: "SV2a",
          rarity: "Double Rare",
          image: null,
          marketPrice: 1.46,
          currency: "EUR",
          source: "TCGdex / Cardmarket",
          updatedAt: null
        }],
        total: 210
      });
    };

    const result = await new CardexClient({
      baseUrl: "https://cards.example/",
      fetch: fetcher
    }).listCards({ q: "Mew ex", set: "SV2a", limit: 10, offset: 20, sort: "price_desc" });

    const url = new URL(requestUrl);
    expect(url.origin).toBe("https://cards.example");
    expect(url.pathname).toBe("/api/cards");
    expect(url.searchParams.get("q")).toBe("Mew ex");
    expect(url.searchParams.get("set")).toBe("SV2a");
    expect(url.searchParams.get("limit")).toBe("10");
    expect(url.searchParams.get("offset")).toBe("20");
    expect(url.searchParams.get("sort")).toBe("price_desc");
    expect(result.cards[0].id).toBe("SV2a-151");
    expect(result.total).toBe(210);
  });

  it("surfaces API errors without returning a success-shaped response", async () => {
    const fetcher: typeof fetch = async () => new Response("Invalid search.", { status: 400 });
    const client = new CardexClient({ baseUrl: "https://cards.example", fetch: fetcher });

    await expect(client.listCards()).rejects.toThrow("Cardex API 錯誤 400：Invalid search.");
  });

  it("requests a validated collection valuation", async () => {
    let requestUrl = "";
    let requestBody = "";
    const client = new CardexClient({
      baseUrl: "https://cards.example",
      fetch: async (input, init) => {
        requestUrl = String(input);
        requestBody = String(init?.body);
        return Response.json({
          total: 3,
          previousTotal: 3,
          change: 0,
          changePercent: 0,
          pricedItems: 2,
          totalItems: 2,
          currency: "EUR"
        });
      }
    });

    const result = await client.valueCollection({
      items: [{ cardId: "SV2a-151", quantity: 2 }],
      currency: "EUR"
    });

    expect(new URL(requestUrl).pathname).toBe("/api/valuation");
    expect(JSON.parse(requestBody)).toEqual({
      items: [{ cardId: "SV2a-151", quantity: 2 }],
      currency: "EUR"
    });
    expect(result.total).toBe(3);
  });
});
