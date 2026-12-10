import {
  convertCurrency,
  type Card,
  type ExchangeRates,
  type PricePoint
} from "@cardex/shared";

const demoCardData: Omit<Card, "details" | "detailsLanguage">[] = [
  {
    id: "SV2a-205",
    name: "夢幻 ex",
    nameJa: "ミュウex",
    nameZh: "夢幻 ex",
    setName: "Pokémon Card 151",
    setNameZh: "寶可夢卡牌 151",
    setId: "SV2a",
    rarity: "Special Art Rare",
    image: "https://assets.tcgdex.net/ja/SV/SV2a/205",
    marketPrice: 206.83,
    currency: "EUR",
    source: "Demo data",
    updatedAt: null
  },
  {
    id: "SV2a-204",
    name: "閃電鳥 ex",
    nameJa: "サンダーex",
    nameZh: "閃電鳥 ex",
    setName: "Pokémon Card 151",
    setNameZh: "寶可夢卡牌 151",
    setId: "SV2a",
    rarity: "Special Art Rare",
    image: "https://assets.tcgdex.net/ja/SV/SV2a/204",
    marketPrice: 110.41,
    currency: "EUR",
    source: "Demo data",
    updatedAt: null
  },
  {
    id: "SV2a-151",
    name: "夢幻 ex",
    nameJa: "ミュウex",
    nameZh: "夢幻 ex",
    setName: "Pokémon Card 151",
    setNameZh: "寶可夢卡牌 151",
    setId: "SV2a",
    rarity: "Double Rare",
    image: "https://assets.tcgdex.net/ja/SV/SV2a/151",
    marketPrice: 1.46,
    currency: "EUR",
    source: "Demo data",
    updatedAt: null
  },
  {
    id: "SV2a-006",
    name: "噴火龍 ex",
    nameJa: "リザードンex",
    nameZh: "噴火龍 ex",
    setName: "Pokémon Card 151",
    setNameZh: "寶可夢卡牌 151",
    setId: "SV2a",
    rarity: "Double Rare",
    image: "https://assets.tcgdex.net/ja/SV/SV2a/006",
    marketPrice: 2.2,
    currency: "EUR",
    source: "Demo data",
    updatedAt: null
  },
  {
    id: "SV2a-199",
    name: "正輝的轉送",
    nameJa: "マサキの転送",
    nameZh: "正輝的轉送",
    setName: "Pokémon Card 151",
    setNameZh: "寶可夢卡牌 151",
    setId: "SV2a",
    rarity: "Ultra Rare",
    image: "https://assets.tcgdex.net/ja/SV/SV2a/199",
    marketPrice: 2.65,
    currency: "EUR",
    source: "Demo data",
    updatedAt: null
  },
  {
    id: "SV2a-003",
    name: "妙蛙花 ex",
    nameJa: "フシギバナex",
    nameZh: "妙蛙花 ex",
    setName: "Pokémon Card 151",
    setNameZh: "寶可夢卡牌 151",
    setId: "SV2a",
    rarity: "Double Rare",
    image: "https://assets.tcgdex.net/ja/SV/SV2a/003",
    marketPrice: 0.97,
    currency: "EUR",
    source: "Demo data",
    updatedAt: null
  },
  {
    id: "SV2a-189",
    name: "胖可丁 ex",
    nameJa: "プクリンex",
    nameZh: "胖可丁 ex",
    setName: "Pokémon Card 151",
    setNameZh: "寶可夢卡牌 151",
    setId: "SV2a",
    rarity: "Ultra Rare",
    image: "https://assets.tcgdex.net/ja/SV/SV2a/189",
    marketPrice: 3.37,
    currency: "EUR",
    source: "Demo data",
    updatedAt: null
  },
  {
    id: "SV2a-182",
    name: "哈克龍",
    nameJa: "ハクリュー",
    nameZh: "哈克龍",
    setName: "Pokémon Card 151",
    setNameZh: "寶可夢卡牌 151",
    setId: "SV2a",
    rarity: "Art Rare",
    image: "https://assets.tcgdex.net/ja/SV/SV2a/182",
    marketPrice: 12.56,
    currency: "EUR",
    source: "Demo data",
    updatedAt: null
  },
  {
    id: "SV2a-181",
    name: "卡比獸",
    nameJa: "カビゴン",
    nameZh: "卡比獸",
    setName: "Pokémon Card 151",
    setNameZh: "寶可夢卡牌 151",
    setId: "SV2a",
    rarity: "Art Rare",
    image: "https://assets.tcgdex.net/ja/SV/SV2a/181",
    marketPrice: 12.54,
    currency: "EUR",
    source: "Demo data",
    updatedAt: null
  }
];

export const demoCards: Card[] = demoCardData.map((card) => ({
  ...card,
  details: null,
  detailsLanguage: null
}));

export const demoCollection: Record<string, number> = {
  "SV2a-205": 1,
  "SV2a-204": 1,
  "SV2a-182": 2,
  "SV2a-151": 3
};

export function makeDemoHistory(cardId: string, days = 30): PricePoint[] {
  const card = demoCards.find((candidate) => candidate.id === cardId);
  return createDemoHistory(cardId, card?.marketPrice ?? 10, days, card?.currency ?? "EUR");
}

export function makeCardHistory(
  card: Pick<Card, "id" | "marketPrice" | "currency">,
  days: number
): PricePoint[] {
  if (card.marketPrice === null) return [];
  return createDemoHistory(card.id, card.marketPrice, days, card.currency);
}

function createDemoHistory(
  cardId: string,
  finalPrice: number,
  days: number,
  currency: PricePoint["currency"] = "EUR"
): PricePoint[] {
  const seed = cardId.split("").reduce((total, char) => total + char.charCodeAt(0), 0);
  const startPrice = finalPrice / (1 + Math.sin(seed) * 0.11);

  return Array.from({ length: days }, (_, index) => {
    const progress = index / Math.max(days - 1, 1);
    const wave = Math.sin(index * 0.52 + seed) * finalPrice * 0.035;
    const price = index === days - 1
      ? finalPrice
      : Math.max(0.01, startPrice + (finalPrice - startPrice) * progress + wave);
    const day = new Date();
    day.setDate(day.getDate() - (days - 1 - index));
    return {
      date: day.toISOString().slice(0, 10),
      price,
      currency,
      language: "unknown",
      condition: "unknown"
    };
  });
}

export function makePortfolioHistory(
  collection: readonly { cardId: string; quantity: number }[],
  cards: ReadonlyMap<string, Card>,
  days: number,
  cardHistories?: ReadonlyMap<string, readonly PricePoint[]>,
  rates?: ExchangeRates
): PricePoint[] {
  const series = collection.flatMap((item) => {
    const card = cards.get(item.cardId);
    if (!card || card.marketPrice === null) return [];
    const history = cardHistories?.get(item.cardId);
    const points = history && history.length > 1
      ? history
      : createDemoHistory(item.cardId, card.marketPrice, days, card.currency);
    return [{ card, quantity: item.quantity, points }];
  });

  if (series.length === 0) return [];

  return Array.from({ length: days }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (days - 1 - index));
    const dateKey = date.toISOString().slice(0, 10);
    const price = series.reduce((total, entry) => {
      const points = entry.points.filter((point) => point.date.slice(0, 10) <= dateKey);
      const point = points.at(-1) ?? entry.points[0];
      const pointPrice = point?.price ?? 0;
      const priceInEur = point?.currency === "EUR" || !rates
        ? pointPrice
        : convertCurrency(pointPrice, point.currency, "EUR", rates);
      return total + priceInEur * entry.quantity;
    }, 0);
    return {
      date: dateKey,
      price,
      currency: "EUR",
      language: "unknown",
      condition: "unknown"
    };
  });
}
