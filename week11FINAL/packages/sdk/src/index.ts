import {
  AlertInputSchema,
  AlertSchema,
  CardListResponseSchema,
  CardSchema,
  CardSetListResponseSchema,
  CollectionValuationSchema,
  ExchangeRatesSchema,
  HistoryResponseSchema,
  ValuationInputSchema,
  type AlertInput,
  type Card,
  type CardListResponse,
  type CardSetListResponse,
  type CollectionValuation,
  type ExchangeRates,
  type HistoryResponse,
  type ValuationInput
} from "@cardex/shared";

export * from "@cardex/shared";

export interface CardexOptions {
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
}

export class CardexClient {
  private readonly baseUrl: string;
  private readonly fetcher: typeof globalThis.fetch;

  constructor(options: CardexOptions = {}) {
    this.baseUrl = (options.baseUrl ?? "http://localhost:8787").replace(/\/+$/, "");
    this.fetcher = (options.fetch ?? globalThis.fetch).bind(globalThis);
  }

  async listCards(params: {
    q?: string;
    set?: string;
    limit?: number;
    offset?: number;
    sort?: "name" | "price_desc";
  } = {}): Promise<CardListResponse> {
    const query = new URLSearchParams();
    if (params.q) query.set("q", params.q);
    if (params.set) query.set("set", params.set);
    if (params.limit !== undefined) query.set("limit", String(params.limit));
    if (params.offset !== undefined) query.set("offset", String(params.offset));
    if (params.sort !== undefined) query.set("sort", params.sort);
    const suffix = query.size > 0 ? `?${query.toString()}` : "";
    const data = await this.request(`/api/cards${suffix}`);
    return CardListResponseSchema.parse(data);
  }

  async getCatalog(): Promise<CardListResponse> {
    return CardListResponseSchema.parse(await this.request("/api/catalog"));
  }

  async listSets(): Promise<CardSetListResponse> {
    return CardSetListResponseSchema.parse(await this.request("/api/sets"));
  }

  async getCard(cardId: string, includeDetails = true): Promise<Card> {
    const detailsQuery = includeDetails ? "" : "?details=0";
    return CardSchema.parse(await this.request(
      `/api/cards/${encodeURIComponent(cardId)}${detailsQuery}`
    ));
  }

  async getHistory(cardId: string, days = 30): Promise<HistoryResponse> {
    const query = new URLSearchParams({ days: String(days) });
    return HistoryResponseSchema.parse(
      await this.request(`/api/cards/${encodeURIComponent(cardId)}/history?${query}`)
    );
  }

  async getExchangeRates(): Promise<ExchangeRates> {
    return ExchangeRatesSchema.parse(await this.request("/api/exchange-rates"));
  }

  async valueCollection(input: ValuationInput): Promise<CollectionValuation> {
    const body = ValuationInputSchema.parse(input);
    return CollectionValuationSchema.parse(await this.request("/api/valuation", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    }));
  }

  async createAlert(input: AlertInput): Promise<{ id: string }> {
    const body = AlertInputSchema.parse(input);
    const response = await this.request("/api/alerts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    });
    const alert = AlertSchema.parse(response);
    return { id: alert.id };
  }

  private async request(path: string, init?: RequestInit): Promise<unknown> {
    const response = await this.fetcher(`${this.baseUrl}${path}`, init);
    if (!response.ok) {
      const message = await response.text();
      throw new Error(`Cardex API 錯誤 ${response.status}：${message || response.statusText}`);
    }
    return response.json();
  }
}
