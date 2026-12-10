import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Check,
  ChevronDown,
  Clock3,
  ExternalLink,
  Eye,
  Flame,
  Heart,
  Layers3,
  LineChart,
  LayoutDashboard,
  ListFilter,
  Menu,
  Minus,
  Plus,
  ReceiptText,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Trophy,
  Upload,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import type { Card, CardSet, Currency, ExchangeRates, PricePoint } from "@cardex/shared";
import {
  CardexClient,
  calculateCollectionValue,
  convertCurrency
} from "@cardex/sdk";
import {
  demoCards,
  demoCollection,
  makeCardHistory,
  makePortfolioHistory
} from "./data";
import { getCardImageUrl } from "./card-image";

const apiBaseUrl = import.meta.env.VITE_API_URL ?? "";
const api = new CardexClient({
  baseUrl: apiBaseUrl
});

const previewExchangeRates: ExchangeRates = {
  base: "EUR",
  rates: {
    EUR: 1,
    USD: 1.085,
    JPY: 165.2,
    TWD: 35.05
  },
  updatedAt: new Date(0).toISOString(),
  source: "preview"
};

const collectionsKey = "cardex.collection.v1";
const alertsKey = "cardex.alerts.v1";
const recentCardsKey = "cardex.recent-cards.v1";
const wishlistKey = "cardex.wishlist.v1";
const tradesKey = "cardex.trades.v1";
const goalsKey = "cardex.goals.v1";

const navigationLabels = [
  "總覽",
  "卡牌圖鑑",
  "我的收藏",
  "降價提醒",
  "願望清單",
  "交易紀錄",
  "稀有度篩選",
  "價格排行榜",
  "收藏目標",
  "匯出／備份",
  "月度報告"
];

function readActiveTab(): string {
  const hash = window.location.hash.replace(/^#/, "");
  if (navigationLabels.includes(decodeURIComponent(hash))) return decodeURIComponent(hash);
  return "總覽";
}

function readRecentCards(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(recentCardsKey) || "[]");
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string").slice(0, 6)
      : [];
  } catch {
    return [];
  }
}

type SavedAlert = {
  email: string;
  cardId: string;
  targetPrice: number;
  currency: Currency;
};

type TradeRecord = {
  id: string;
  cardId: string;
  kind: "買入" | "賣出" | "交換";
  quantity: number;
  price: number;
  currency: Currency;
  date: string;
  note: string;
};

type CollectionGoal = {
  id: string;
  name: string;
  setId: string;
  target: number;
};

function readStringArray(key: string): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function readTrades(): TradeRecord[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(tradesKey) || "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is TradeRecord =>
      item !== null
      && typeof item === "object"
      && "id" in item
      && "cardId" in item
      && "kind" in item
      && "quantity" in item
      && "price" in item
      && "currency" in item
      && "date" in item
      && "note" in item
    ) : [];
  } catch {
    return [];
  }
}

function readGoals(): CollectionGoal[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(goalsKey) || "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is CollectionGoal =>
      item !== null
      && typeof item === "object"
      && "id" in item
      && "name" in item
      && "setId" in item
      && "target" in item
    ) : [];
  } catch {
    return [];
  }
}

function readCollection(): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(collectionsKey) || "null");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return Object.fromEntries(
        Object.entries(parsed).filter(
          ([id, count]) => typeof id === "string" && Number.isInteger(count) && count > 0
        )
      ) as Record<string, number>;
    }
  } catch {
    localStorage.removeItem(collectionsKey);
  }
  return { ...demoCollection };
}

function readSavedAlerts(): SavedAlert[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(alertsKey) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is SavedAlert =>
      item !== null
      && typeof item === "object"
      && "email" in item
      && typeof item.email === "string"
      && "cardId" in item
      && typeof item.cardId === "string"
      && "targetPrice" in item
      && typeof item.targetPrice === "number"
      && "currency" in item
      && ["EUR", "USD", "JPY", "TWD"].includes(String(item.currency))
    );
  } catch {
    return [];
  }
}

function amountIn(
  value: number,
  currency: Currency,
  displayCurrency: Currency,
  rates: ExchangeRates = previewExchangeRates
): number {
  return convertCurrency(value, currency, displayCurrency, rates);
}

function money(
  value: number | null,
  currency: Currency = "EUR",
  displayCurrency: Currency = "EUR",
  compact = false,
  rates: ExchangeRates = previewExchangeRates
): string {
  if (value === null) return "—";
  const converted = amountIn(value, currency, displayCurrency, rates);
  return new Intl.NumberFormat("zh-TW", {
    style: "currency",
    currency: displayCurrency,
    maximumFractionDigits: converted < 10 ? 2 : 0,
    notation: compact && converted >= 10000 ? "compact" : "standard"
  }).format(converted);
}

function cardName(card: Card): string {
  return card.nameZh || card.nameJa || card.name || card.id;
}

function cardSetName(card: Card): string {
  return card.setNameZh || card.setName || card.setId;
}

function rarityName(rarity: string): string {
  const labels: Record<string, string> = {
    "special art rare": "特別插畫稀有",
    "art rare": "插畫稀有",
    "ultra rare": "超級稀有",
    "double rare": "雙重稀有",
    "illustration rare": "插畫稀有",
    "special illustration rare": "特別插畫稀有",
    "hyper rare": "高級稀有",
    "secret rare": "秘稀",
    "rare": "稀有",
    "uncommon": "非普通",
    "common": "普通"
  };
  return labels[rarity.trim().toLocaleLowerCase()] ?? rarity;
}

function detailsLabel(value: string): string {
  const labels: Record<string, string> = {
    Pokemon: "寶可夢",
    "Stage 1": "一階",
    "Stage 2": "二階",
    Basic: "基礎",
    Grass: "草",
    Fire: "火",
    Water: "水",
    Lightning: "雷",
    Psychic: "超",
    Fighting: "格鬥",
    Darkness: "惡",
    Metal: "鋼",
    Dragon: "龍",
    Colorless: "無色"
  };
  return labels[value] ?? value;
}

function variantLabel(value: string): string {
  const labels: Record<string, string> = {
    firstEdition: "初版",
    holo: "閃卡",
    normal: "普通卡",
    reverse: "反轉閃卡",
    wPromo: "宣傳卡"
  };
  return labels[value] ?? value;
}

function withDemoData(card: Card): Card {
  const demo = demoCards.find((candidate) => candidate.id === card.id);
  if (!demo || card.marketPrice !== null) return card;
  return {
    ...card,
    nameZh: card.nameZh || demo.nameZh,
    nameJa: card.nameJa || demo.nameJa,
    setNameZh: card.setNameZh || demo.setNameZh,
    image: card.image || demo.image,
    marketPrice: demo.marketPrice,
    currency: demo.currency,
    source: "示意資料"
  };
}

function CardArt({
  card,
  className = ""
}: {
  card: Card;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const imageUrl = getCardImageUrl(card.image, apiBaseUrl);
  return (
    <div className={`card-art ${className}`} aria-label={cardName(card)}>
      {imageUrl && !failed ? (
        <img
          src={imageUrl}
          alt={`${cardName(card)} 寶可夢卡牌`}
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="art-fallback" aria-hidden="true">
          <span>{cardName(card).slice(0, 1) || "寶"}</span>
          <small className="art-fallback-label">
            {card.image ? "圖片載入失敗" : "來源未提供圖片"}
          </small>
          <small>{card.setId}</small>
        </div>
      )}
    </div>
  );
}

function AreaChart({
  points,
  displayCurrency,
  rates,
  emptyMessage,
  title
}: {
  points: PricePoint[];
  displayCurrency: Currency;
  rates: ExchangeRates;
  emptyMessage: string;
  title: string;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const width = 720;
  const height = 220;
  const padding = { top: 14, right: 12, bottom: 28, left: 12 };
  const values = points.map((point) => amountIn(point.price, point.currency, displayCurrency, rates));
  if (values.length === 0) {
    return <div className="chart-empty">{emptyMessage}</div>;
  }
  const low = Math.min(...values) * 0.88;
  const high = Math.max(...values) * 1.12;
  const range = high - low || 1;
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const coords = values.map((value, index) => ({
    x: padding.left + (index / Math.max(values.length - 1, 1)) * chartWidth,
    y: padding.top + ((high - value) / range) * chartHeight
  }));
  const line = coords.map((point, index) => `${index ? "L" : "M"}${point.x},${point.y}`).join(" ");
  const area = `${line} L${coords.at(-1)?.x ?? width},${height - padding.bottom} L${padding.left},${height - padding.bottom} Z`;
  const active = activeIndex === null ? null : points[activeIndex];
  const activePoint = activeIndex === null ? null : coords[activeIndex];

  return (
    <div className="chart-wrap">
      {active && activePoint ? (
        <div
          className="chart-tooltip"
          style={{
            left: `${(activePoint.x / width) * 100}%`,
            top: `${Math.max((activePoint.y / height) * 100 - 25, 0)}%`
          }}
        >
          <span>{money(active.price, active.currency, displayCurrency, false, rates)}</span>
          <small>{new Date(active.date).toLocaleDateString("zh-TW", { month: "numeric", day: "numeric" })}</small>
        </div>
      ) : null}
      <svg
        className="price-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${points.length} 天${title}走勢`}
        preserveAspectRatio="none"
        onMouseLeave={() => setActiveIndex(null)}
      >
        <defs>
          <linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#b9ddbb" stopOpacity=".54" />
            <stop offset="100%" stopColor="#b9ddbb" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 1, 2].map((row) => {
          const y = padding.top + (chartHeight / 2) * row;
          return <line key={row} x1={padding.left} x2={width - padding.right} y1={y} y2={y} className="chart-grid" />;
        })}
        <path d={area} fill="url(#chartFill)" />
        <path d={line} className="chart-line" />
        {coords.map((point, index) => (
          <rect
            key={points[index].date}
            x={point.x - 6}
            y={0}
            width={12}
            height={height - padding.bottom}
            className="chart-hit-area"
            onMouseEnter={() => setActiveIndex(index)}
          />
        ))}
        {activePoint ? <circle cx={activePoint.x} cy={activePoint.y} r="4" className="chart-dot" /> : null}
        <text x={padding.left} y={height - 5} className="chart-label">{points.length} 天前</text>
        <text x={width - padding.right} y={height - 5} textAnchor="end" className="chart-label">今天</text>
      </svg>
    </div>
  );
}

export default function App() {
  const [cards, setCards] = useState<Card[]>(demoCards);
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [collection, setCollection] = useState<Record<string, number>>(readCollection);
  const [savedAlerts, setSavedAlerts] = useState<SavedAlert[]>(readSavedAlerts);
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => readStringArray(wishlistKey));
  const [trades, setTrades] = useState<TradeRecord[]>(readTrades);
  const [goals, setGoals] = useState<CollectionGoal[]>(readGoals);
  const [rarityFilter, setRarityFilter] = useState("");
  const [rarityCards, setRarityCards] = useState<Card[]>([]);
  const [rarityTotal, setRarityTotal] = useState(0);
  const [rarityHasMore, setRarityHasMore] = useState(false);
  const [rarityVisibleCount, setRarityVisibleCount] = useState(24);
  const [rarityLoading, setRarityLoading] = useState(false);
  const [rarityLoadingMore, setRarityLoadingMore] = useState(false);
  const [rarityLoadError, setRarityLoadError] = useState(false);
  const [rarityLoaded, setRarityLoaded] = useState(false);
  const [rarityReload, setRarityReload] = useState(0);
  const [tradeCardId, setTradeCardId] = useState("");
  const [tradeKind, setTradeKind] = useState<TradeRecord["kind"]>("買入");
  const [tradeQuantity, setTradeQuantity] = useState("1");
  const [tradePrice, setTradePrice] = useState("");
  const [tradeNote, setTradeNote] = useState("");
  const [goalName, setGoalName] = useState("");
  const [goalSetId, setGoalSetId] = useState("");
  const [goalTarget, setGoalTarget] = useState("10");
  const [search, setSearch] = useState("");
  const [collectionSearch, setCollectionSearch] = useState("");
  const [collectionFilterOpen, setCollectionFilterOpen] = useState(false);
  const [collectionRarity, setCollectionRarity] = useState("");
  const [collectionSort, setCollectionSort] = useState("name");
  const [selectedSet, setSelectedSet] = useState("");
  const [sets, setSets] = useState<CardSet[]>([]);
  const [collectionCards, setCollectionCards] = useState<Record<string, Card>>({});
  const sidebarRef = useRef<HTMLElement>(null);
  const workspaceTabsRef = useRef<HTMLElement>(null);
  const pendingCardLoads = useRef(new Set<string>());
  const [sortByPrice, setSortByPrice] = useState(true);
  const [mostValuableCards, setMostValuableCards] = useState<Card[]>([]);
  const [pricedCacheCount, setPricedCacheCount] = useState(0);
  const [loadingValuableCards, setLoadingValuableCards] = useState(false);
  const [rankingCards, setRankingCards] = useState<Card[]>([]);
  const [rankingTotal, setRankingTotal] = useState(0);
  const [rankingVisibleCount, setRankingVisibleCount] = useState(50);
  const [rankingLoading, setRankingLoading] = useState(false);
  const [rankingLoadError, setRankingLoadError] = useState(false);
  const [rankingLoaded, setRankingLoaded] = useState(false);
  const [rankingReload, setRankingReload] = useState(0);
  const [catalogTotal, setCatalogTotal] = useState(demoCards.length);
  const [catalogLimit, setCatalogLimit] = useState(24);
  const [activeTab, setActiveTab] = useState(readActiveTab);
  const [workspaceScroll, setWorkspaceScroll] = useState({ position: 0, max: 0 });
  const [recentCardIds, setRecentCardIds] = useState<string[]>(readRecentCards);
  const [displayCurrency, setDisplayCurrency] = useState<Currency>("EUR");
  const [exchangeRates, setExchangeRates] = useState<ExchangeRates>(previewExchangeRates);
  const [exchangeRatesLive, setExchangeRatesLive] = useState(false);
  const [history, setHistory] = useState<PricePoint[]>(() =>
    makePortfolioHistory(
      Object.entries(demoCollection).map(([cardId, quantity]) => ({ cardId, quantity })),
      new Map(demoCards.map((card) => [card.id, card])),
      30,
      undefined,
      previewExchangeRates
    )
  );
  const [selectedTrendHistory, setSelectedTrendHistory] = useState<PricePoint[]>([]);
  const [selectedTrendHistoryIsPreview, setSelectedTrendHistoryIsPreview] = useState(true);
  const [selectedTrendHistoryLoading, setSelectedTrendHistoryLoading] = useState(false);
  const [selectedTrendCardId, setSelectedTrendCardId] = useState("");
  const [historyIsPreview, setHistoryIsPreview] = useState(true);
  const [historyRange, setHistoryRange] = useState("30D");
  const [selectedCard, setSelectedCard] = useState<Card | null>(null);
  const [alertCard, setAlertCard] = useState<Card | null>(null);
  const [alertTarget, setAlertTarget] = useState("");
  const [alertEmail, setAlertEmail] = useState("");
  const [toast, setToast] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [sidebarPanel, setSidebarPanel] = useState<"workspace" | "settings" | "profile" | null>(null);
  const [priceSource, setPriceSource] = useState<"tcglookup" | "tcgdex" | "preview">("preview");
  const live = priceSource !== "preview";

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const catalog = await api.getCatalog();
        if (cancelled) return;
        const merged = catalog.cards.map(withDemoData);
        setCards(merged);
        setCatalogTotal(catalog.total);
        setPriceSource(catalog.cards.some((card) => card.source.includes("TCG Price Lookup"))
          ? "tcglookup"
          : catalog.cards.some((card) => card.source.includes("TCGdex"))
            ? "tcgdex"
            : "preview");
      } catch (error) {
        console.error("無法從 API 載入完整卡牌圖鑑。", error);
        if (!cancelled) {
          setCards(demoCards);
          setCatalogTotal(demoCards.length);
          setPriceSource("preview");
        }
      } finally {
        if (!cancelled) setCatalogLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setCatalogLimit(24);
  }, [search, selectedSet]);

  useEffect(() => {
    if (activeTab !== "稀有度篩選" || rarityLoaded || !catalogLoaded) return;
    setRarityLoading(true);
    setRarityLoadError(false);
    setRarityCards(cards);
    setRarityTotal(cards.length);
    setRarityHasMore(false);
    setRarityLoaded(true);
    setRarityLoading(false);
  }, [activeTab, cards, catalogLoaded, rarityLoaded, rarityReload]);

  useEffect(() => {
    if (activeTab !== "價格排行榜" || rankingLoaded || !catalogLoaded) return;
    setRankingLoading(true);
    setRankingLoadError(false);
    const pricedCards = cards
      .filter((card) => card.marketPrice !== null)
      .sort((left, right) => (right.marketPrice ?? 0) - (left.marketPrice ?? 0));
    setRankingCards(pricedCards);
    setRankingTotal(pricedCards.length);
    setRankingLoaded(true);
    setRankingLoading(false);
  }, [activeTab, cards, catalogLoaded, rankingLoaded, rankingReload]);

  useEffect(() => {
    const pricedCards = cards
      .filter((card) => card.marketPrice !== null)
      .sort((left, right) => (right.marketPrice ?? 0) - (left.marketPrice ?? 0));
    setMostValuableCards(pricedCards.slice(0, 5));
    setPricedCacheCount(pricedCards.length);
    setLoadingValuableCards(false);
  }, [cards, collectionCards]);

  useEffect(() => {
    let cancelled = false;
    void api.listSets().then((result) => {
      if (!cancelled) setSets(result.sets);
    }).catch((error: unknown) => {
      console.error("無法載入卡牌系列。", error);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void api.getExchangeRates().then((rates) => {
      if (!cancelled) {
        setExchangeRates(rates);
        setExchangeRatesLive(true);
      }
    }).catch((error: unknown) => {
      console.error("無法載入匯率資料，暫以示意匯率顯示。", error);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(collectionsKey, JSON.stringify(collection));
    } catch (error) {
      console.error("無法在此裝置儲存收藏清單。", error);
    }
  }, [collection]);

  useEffect(() => {
    localStorage.setItem(wishlistKey, JSON.stringify(wishlistIds));
  }, [wishlistIds]);

  useEffect(() => {
    localStorage.setItem(tradesKey, JSON.stringify(trades));
  }, [trades]);

  useEffect(() => {
    localStorage.setItem(goalsKey, JSON.stringify(goals));
  }, [goals]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const nextHash = `#${encodeURIComponent(activeTab)}`;
    if (window.location.hash !== nextHash) window.history.replaceState(null, "", nextHash);
  }, [activeTab]);

  useEffect(() => {
    const tabs = workspaceTabsRef.current;
    const activeButton = tabs?.querySelector<HTMLButtonElement>(".workspace-tab-active");
    const slider = tabs?.parentElement?.querySelector<HTMLInputElement>(".workspace-tabs-scroll-control input");
    if (!tabs || !activeButton || !slider) return;

    const tabsStyle = window.getComputedStyle(tabs);
    const leftPadding = Number.parseFloat(tabsStyle.paddingLeft) || 0;
    const rightPadding = Number.parseFloat(tabsStyle.paddingRight) || 0;
    const contentWidth = Math.max(1, tabs.scrollWidth - leftPadding - rightPadding);
    const tabsBounds = tabs.getBoundingClientRect();
    const buttonBounds = activeButton.getBoundingClientRect();
    const position = buttonBounds.left - tabsBounds.left + tabs.scrollLeft - leftPadding
      + buttonBounds.width / 2;
    const thumbTravel = Math.max(0, slider.clientWidth - 24);
    const thumbCenter = 12 + (position / contentWidth) * thumbTravel;
    const desiredScrollLeft = position - thumbCenter;
    tabs.scrollLeft = Math.max(0, Math.min(tabs.scrollWidth - tabs.clientWidth, desiredScrollLeft));
  }, [activeTab]);

  useEffect(() => {
    const tabs = workspaceTabsRef.current;
    if (!tabs) return;

    const updateScrollControl = () => {
      const activeButton = tabs.querySelector<HTMLButtonElement>(".workspace-tab-active");
      if (!activeButton) return;

      const tabsStyle = window.getComputedStyle(tabs);
      const leftPadding = Number.parseFloat(tabsStyle.paddingLeft) || 0;
      const rightPadding = Number.parseFloat(tabsStyle.paddingRight) || 0;
      const tabsBounds = tabs.getBoundingClientRect();
      const activeBounds = activeButton.getBoundingClientRect();
      const position = Math.round(
        activeBounds.left - tabsBounds.left + tabs.scrollLeft - leftPadding + activeBounds.width / 2
      );
      const max = Math.max(1, tabs.scrollWidth - leftPadding - rightPadding);

      setWorkspaceScroll((current) =>
        current.position === position && current.max === max ? current : { position, max }
      );
    };

    updateScrollControl();
    tabs.addEventListener("scroll", updateScrollControl, { passive: true });
    window.addEventListener("resize", updateScrollControl);
    const resizeObserver = new ResizeObserver(updateScrollControl);
    resizeObserver.observe(tabs);
    Array.from(tabs.children).forEach((button) => resizeObserver.observe(button));

    return () => {
      tabs.removeEventListener("scroll", updateScrollControl);
      window.removeEventListener("resize", updateScrollControl);
      resizeObserver.disconnect();
    };
  }, [activeTab]);

  useEffect(() => {
    function handleHashChange(): void {
      setActiveTab(readActiveTab());
    }
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  useEffect(() => {
    if (!sidebarPanel) return;
    function handlePointerDown(event: PointerEvent): void {
      if (event.target instanceof Node && !sidebarRef.current?.contains(event.target)) {
        setSidebarPanel(null);
      }
    }
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") setSidebarPanel(null);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [sidebarPanel]);

  useEffect(() => {
    if (!selectedCard) return;
    setRecentCardIds((current) => {
      const next = [selectedCard.id, ...current.filter((id) => id !== selectedCard.id)].slice(0, 6);
      try {
        localStorage.setItem(recentCardsKey, JSON.stringify(next));
      } catch (error) {
        console.error("無法儲存最近瀏覽卡牌。", error);
      }
      return next;
    });
  }, [selectedCard?.id]);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent): void {
      if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === "k") {
        event.preventDefault();
        setActiveTab((current) => current === "我的收藏" ? "我的收藏" : "卡牌圖鑑");
        window.setTimeout(() => {
          const target = document.querySelector<HTMLInputElement>(".table-search input")
            ?? document.getElementById("catalog-search");
          target?.focus();
        }, 0);
      }
      if (event.key === "Escape") {
        setMenuOpen(false);
        setSelectedCard(null);
        setAlertCard(null);
        setCollectionFilterOpen(false);
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const cardMap = useMemo(() => {
    const result = new Map(cards.map((card) => [card.id, card]));
    for (const [id, cachedCard] of Object.entries(collectionCards)) {
      const current = result.get(id);
      result.set(id, current
        ? { ...current, details: cachedCard.details, detailsLanguage: cachedCard.detailsLanguage }
        : cachedCard);
    }
    return result;
  }, [cards, collectionCards]);

  const recentCards = useMemo(
    () => recentCardIds
      .map((id) => cardMap.get(id) ?? demoCards.find((card) => card.id === id))
      .filter((card): card is Card => Boolean(card)),
    [cardMap, recentCardIds]
  );

  useEffect(() => {
    const missingIds = Object.keys(collection).filter(
      (id) => !cardMap.has(id) && !pendingCardLoads.current.has(id)
    );
    if (missingIds.length === 0) return;
    for (const id of missingIds) pendingCardLoads.current.add(id);
    void Promise.all(missingIds.map(async (id) => {
      try {
        const card = await api.getCard(id, false);
        setCollectionCards((current) => ({ ...current, [id]: card }));
      } catch (error) {
        console.error(`無法載入收藏卡牌 ${id}。`, error);
      } finally {
        pendingCardLoads.current.delete(id);
      }
    }));
  }, [cardMap, collection]);
  const collectionItems = useMemo(
    () => Object.entries(collection).map(([cardId, quantity]) => ({ cardId, quantity })),
    [collection]
  );
  const valuation = useMemo(
    () => calculateCollectionValue(collectionItems, cardMap, "EUR", exchangeRates),
    [collectionItems, cardMap, exchangeRates]
  );
  const visibleCards = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const setQuery = selectedSet.trim().toLocaleLowerCase();
    const matches = cards.filter((card) => {
      const matchesQuery = !query
        || `${cardName(card)} ${card.name} ${card.nameJa} ${card.nameZh} ${cardSetName(card)} ${card.setName} ${card.setNameZh} ${card.id} ${card.rarity}`
          .toLocaleLowerCase().includes(query);
      const matchesSet = !setQuery
        || `${card.setId} ${cardSetName(card)} ${card.setName} ${card.setNameZh}`
          .toLocaleLowerCase().includes(setQuery);
      return matchesQuery && matchesSet;
    });
    if (!sortByPrice) return matches;
    return [...matches].sort((left, right) => {
      const leftPrice = left.marketPrice === null
        ? -1
        : amountIn(left.marketPrice, left.currency, "EUR", exchangeRates);
      const rightPrice = right.marketPrice === null
        ? -1
        : amountIn(right.marketPrice, right.currency, "EUR", exchangeRates);
      return rightPrice - leftPrice;
    });
  }, [cards, search, selectedSet, sortByPrice, exchangeRates]);
  const matchingCatalogTotal = visibleCards.length;
  const matchingPricedCount = visibleCards.filter((card) => card.marketPrice !== null).length;
  const showcaseCards = useMemo(
    () => visibleCards.slice(0, catalogLimit),
    [visibleCards, catalogLimit]
  );
  const ownedCards = useMemo(
    () => Object.entries(collection)
      .map(([id, quantity]) => ({ card: cardMap.get(id), quantity }))
      .filter((entry): entry is { card: Card; quantity: number } => Boolean(entry.card)),
    [cardMap, collection]
  );
  const selectedTrendEntry = ownedCards.find(({ card }) => card.id === selectedTrendCardId)
    ?? ownedCards[0];
  const selectedTrendCard = selectedTrendEntry?.card;
  const filteredOwnedCards = useMemo(() => {
    const query = collectionSearch.trim().toLocaleLowerCase();
    const filtered = ownedCards.filter(({ card }) => {
      const matchesQuery = !query || `${cardName(card)} ${card.nameJa} ${cardSetName(card)} ${card.id}`.toLocaleLowerCase().includes(query);
      const matchesRarity = !collectionRarity
        || card.rarity.trim().toLocaleLowerCase() === collectionRarity.trim().toLocaleLowerCase();
      return matchesQuery && matchesRarity;
    });
    if (collectionSort === "value") {
      return [...filtered].sort((left, right) => {
        const leftValue = left.card.marketPrice === null
          ? 0
          : amountIn(left.card.marketPrice * left.quantity, left.card.currency, "EUR", exchangeRates);
        const rightValue = right.card.marketPrice === null
          ? 0
          : amountIn(right.card.marketPrice * right.quantity, right.card.currency, "EUR", exchangeRates);
        return rightValue - leftValue;
      });
    }
    if (collectionSort === "quantity") {
      return [...filtered].sort((left, right) => right.quantity - left.quantity);
    }
    return [...filtered].sort((left, right) =>
      cardName(left.card).localeCompare(cardName(right.card), "zh-TW"));
  }, [collectionSearch, ownedCards, collectionRarity, collectionSort, exchangeRates]);
  const allRarityCards = useMemo(() => {
    const uniqueCards = new Map(rarityCards.map((card) => [card.id, card]));
    for (const { card } of ownedCards) uniqueCards.set(card.id, card);
    return [...uniqueCards.values()];
  }, [rarityCards, ownedCards]);
  const rarityOptions = useMemo(
    () => [...new Set(allRarityCards.map((card) => card.rarity).filter(Boolean))].sort(),
    [allRarityCards]
  );
  const filteredRarityCards = useMemo(
    () => allRarityCards.filter((card) =>
      !rarityFilter || card.rarity.trim().toLocaleLowerCase() === rarityFilter.trim().toLocaleLowerCase()
    ),
    [allRarityCards, rarityFilter]
  );
  const visibleRarityCards = filteredRarityCards.slice(0, rarityVisibleCount);
  const visibleRankingCards = rankingCards.slice(0, rankingVisibleCount);
  const portfolioHistory = history;
  const periodDays = historyRange === "7D" ? 7 : historyRange === "90D" ? 90 : 30;
  const initialPortfolioValue = portfolioHistory[0]?.price ?? valuation.total;
  const periodChange = valuation.total - initialPortfolioValue;
  const periodChangePercent = initialPortfolioValue === 0
    ? 0
    : (periodChange / initialPortfolioValue) * 100;
  const selectedTrendCurrentPoint = selectedTrendHistory.at(-1);
  const selectedTrendValue = selectedTrendEntry
    ? selectedTrendCard?.marketPrice !== null && selectedTrendCard?.marketPrice !== undefined
      ? amountIn(
        selectedTrendCard.marketPrice * selectedTrendEntry.quantity,
        selectedTrendCard.currency,
        displayCurrency,
        exchangeRates
      )
      : selectedTrendCurrentPoint
        ? amountIn(
          selectedTrendCurrentPoint.price,
          selectedTrendCurrentPoint.currency,
          displayCurrency,
          exchangeRates
        )
        : null
    : null;
  const selectedTrendInitialValue = selectedTrendHistory[0]
    ? amountIn(
      selectedTrendHistory[0].price,
      selectedTrendHistory[0].currency,
      displayCurrency,
      exchangeRates
    )
    : selectedTrendValue;
  const selectedTrendChange = selectedTrendValue !== null && selectedTrendInitialValue !== null
    ? selectedTrendValue - selectedTrendInitialValue
    : 0;
  const selectedTrendChangePercent = selectedTrendHistory.length > 1
    && selectedTrendValue !== null
    && selectedTrendInitialValue !== null
    ? selectedTrendInitialValue === 0
      ? 0
      : (selectedTrendChange / selectedTrendInitialValue) * 100
    : null;
  useEffect(() => {
    if (!selectedTrendEntry || !selectedTrendCard) {
      setSelectedTrendHistory([]);
      setSelectedTrendHistoryIsPreview(false);
      setSelectedTrendHistoryLoading(false);
      return;
    }

    let cancelled = false;
    const previewPoints = makeCardHistory(selectedTrendCard, periodDays).map((point) => ({
      ...point,
      price: point.price * selectedTrendEntry.quantity
    }));
    setSelectedTrendHistory(previewPoints);
    setSelectedTrendHistoryIsPreview(true);
    setSelectedTrendHistoryLoading(true);
    async function loadSelectedTrend(): Promise<void> {
      try {
        const result = await api.getHistory(selectedTrendCard.id, periodDays);
        const hasHistory = result.history.length > 1;
        const points = hasHistory ? result.history : previewPoints;
        if (!cancelled) {
          setSelectedTrendHistory(hasHistory
            ? points.map((point) => ({
              ...point,
              price: point.price * selectedTrendEntry.quantity
            }))
            : points);
          setSelectedTrendHistoryIsPreview(!hasHistory);
        }
      } catch (error) {
        console.error(`無法載入卡牌 ${selectedTrendCard.id} 的歷史行情。`, error);
        if (!cancelled) {
          setSelectedTrendHistory(previewPoints);
          setSelectedTrendHistoryIsPreview(true);
        }
      } finally {
        if (!cancelled) setSelectedTrendHistoryLoading(false);
      }
    }

    void loadSelectedTrend();
    return () => {
      cancelled = true;
    };
  }, [selectedTrendEntry, selectedTrendCard, periodDays]);

  useEffect(() => {
    if (
      !selectedCard
      || selectedCard.details
      || selectedCard.source.startsWith("TCG Price Lookup")
    ) return;
    let cancelled = false;
    void api.getCard(selectedCard.id).then((card) => {
      if (!cancelled) setSelectedCard((current) => current?.id === card.id ? card : current);
    }).catch((error: unknown) => {
      console.error(`無法載入卡牌 ${selectedCard.id} 的詳細資料。`, error);
      if (!cancelled) setToast("無法載入卡牌詳細資料，請稍後再試。");
    });
    return () => {
      cancelled = true;
    };
  }, [selectedCard]);

  useEffect(() => {
    if (collectionItems.length === 0) {
      setHistory([]);
      setHistoryIsPreview(false);
      return;
    }
    let cancelled = false;
    async function loadPortfolioHistory(): Promise<void> {
      try {
        const entries = await Promise.all(collectionItems.map(async ({ cardId }) => {
          const result = await api.getHistory(cardId, periodDays);
          return [cardId, result.history] as const;
        }));
        const cardHistories = new Map(entries);
        const completeHistory = entries.every(([, points]) => points.length > 1);
        if (!cancelled) {
          setHistory(makePortfolioHistory(
            collectionItems,
            cardMap,
            periodDays,
            completeHistory ? cardHistories : undefined,
            exchangeRates
          ));
          setHistoryIsPreview(!completeHistory);
        }
      } catch {
        if (!cancelled) {
          setHistory(makePortfolioHistory(collectionItems, cardMap, periodDays, undefined, exchangeRates));
          setHistoryIsPreview(true);
        }
      }
    }
    void loadPortfolioHistory();
    return () => {
      cancelled = true;
    };
  }, [collectionItems, cardMap, periodDays, exchangeRates]);

  function updateCollection(cardId: string, change: number): void {
    setCollection((current) => {
      const next = { ...current };
      const quantity = (next[cardId] ?? 0) + change;
      if (quantity > 0) next[cardId] = quantity;
      else delete next[cardId];
      return next;
    });
    if (change < 0) {
      const card = cardMap.get(cardId) ?? demoCards.find((candidate) => candidate.id === cardId);
      setToast(`${card ? cardName(card) : cardId} 已減少一張。`);
    }
  }

  async function saveAlert(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!alertCard || !alertTarget) return;
    const targetInEur = amountIn(Number(alertTarget), displayCurrency, "EUR", exchangeRates);
    const alert = {
      email: alertEmail.trim(),
      cardId: alertCard.id,
      targetPrice: targetInEur,
      currency: "EUR" as const
    };
    if (!alert.email) {
      setToast("未建立提醒：請提供有效的 Email。");
      return;
    }
    try {
      await api.createAlert(alert);
      const saved = [...readSavedAlerts(), alert];
      localStorage.setItem(alertsKey, JSON.stringify(saved));
      setSavedAlerts(saved);
      setAlertCard(null);
      setAlertTarget("");
      setAlertEmail("");
      setToast("價格提醒已建立。");
    } catch (error) {
      console.error("無法建立價格提醒。", error);
      setToast("無法建立提醒，請檢查 API 連線後再試。");
    }
  }

  function deleteAlert(index: number): void {
    const saved = savedAlerts.filter((_, alertIndex) => alertIndex !== index);
    localStorage.setItem(alertsKey, JSON.stringify(saved));
    setSavedAlerts(saved);
    setToast("價格提醒已刪除。");
  }

  function loadMoreCards(): void {
    setCatalogLimit((count) => count + 24);
  }

  async function loadMoreRarityCards(): Promise<void> {
    if (rarityVisibleCount < filteredRarityCards.length) {
      setRarityVisibleCount((count) => count + 24);
      return;
    }
    setRarityVisibleCount((count) => count + 24);
  }

  function toggleWishlist(cardId: string): void {
    setWishlistIds((current) => {
      const exists = current.includes(cardId);
      setToast(exists ? "已從願望清單移除。" : "已加入願望清單。");
      return exists ? current.filter((id) => id !== cardId) : [cardId, ...current];
    });
  }

  function addTrade(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!tradeCardId || !tradePrice) return;
    const next: TradeRecord = {
      id: `${Date.now()}-${tradeCardId}`,
      cardId: tradeCardId,
      kind: tradeKind,
      quantity: Math.max(1, Number(tradeQuantity) || 1),
      price: Math.max(0, Number(tradePrice) || 0),
      currency: displayCurrency,
      date: new Date().toISOString().slice(0, 10),
      note: tradeNote.trim()
    };
    setTrades((current) => [next, ...current]);
    setTradePrice("");
    setTradeNote("");
    setToast("交易紀錄已新增。");
  }

  function addGoal(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!goalName.trim()) return;
    const next: CollectionGoal = {
      id: `${Date.now()}-${goalSetId || "goal"}`,
      name: goalName.trim(),
      setId: goalSetId,
      target: Math.max(1, Number(goalTarget) || 1)
    };
    setGoals((current) => [next, ...current]);
    setGoalName("");
    setGoalSetId("");
    setGoalTarget("10");
    setToast("收藏目標已建立。");
  }

  function exportBackup(): void {
    const backup = {
      exportedAt: new Date().toISOString(),
      collection,
      wishlistIds,
      trades,
      goals,
      alerts: savedAlerts
    };
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
    link.download = `cardex-備份-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function importBackup(file: File): void {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const backup = JSON.parse(String(reader.result)) as {
          collection?: Record<string, number>;
          wishlistIds?: string[];
          trades?: TradeRecord[];
          goals?: CollectionGoal[];
          alerts?: SavedAlert[];
        };
        if (backup.collection) setCollection(backup.collection);
        if (backup.wishlistIds) setWishlistIds(backup.wishlistIds);
        if (backup.trades) setTrades(backup.trades);
        if (backup.goals) setGoals(backup.goals);
        if (backup.alerts) {
          setSavedAlerts(backup.alerts);
          localStorage.setItem(alertsKey, JSON.stringify(backup.alerts));
        }
        setToast("備份資料已匯入。");
      } catch (error) {
        console.error("無法匯入備份資料。", error);
        setToast("備份檔案格式不正確。");
      }
    };
    reader.readAsText(file);
  }

  const navigation = [
    { label: "總覽", icon: LayoutDashboard },
    { label: "卡牌圖鑑", icon: Layers3 },
    { label: "我的收藏", icon: Wallet },
    { label: "降價提醒", icon: Eye },
    { label: "願望清單", icon: Heart },
    { label: "交易紀錄", icon: ReceiptText },
    { label: "稀有度篩選", icon: ListFilter },
    { label: "價格排行榜", icon: Trophy },
    { label: "收藏目標", icon: Target },
  ];

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`} ref={sidebarRef}>
        <a className="brand" href="#" onClick={() => setActiveTab("總覽")}>
          <span className="brand-mark"><span /></span>
          <span className="brand-labels">
            <span className="brand-name">cardex<span>.</span></span>
            <small className="brand-credit">資工四 111210529 陳宏傑</small>
          </span>
        </a>
        <div className="sidebar-menu-anchor workspace-menu-anchor">
          <button
            className="workspace-switch"
            type="button"
            aria-label="切換工作區"
            aria-haspopup="menu"
            aria-expanded={sidebarPanel === "workspace"}
            aria-controls="workspace-menu"
            onClick={() => setSidebarPanel((current) => current === "workspace" ? null : "workspace")}
          >
            <div className="workspace-avatar">T</div>
            <div className="workspace-text"><strong>我的收藏</strong><small>個人工作區</small></div>
            <ChevronDown size={15} className={sidebarPanel === "workspace" ? "sidebar-chevron-open" : ""} />
          </button>
          {sidebarPanel === "workspace" && <div className="sidebar-dropdown workspace-dropdown" id="workspace-menu" role="menu" aria-label="工作區選單">
            <span className="sidebar-dropdown-eyebrow">收藏管理</span>
            {[
              { label: "我的收藏", icon: Wallet },
              { label: "降價提醒", icon: Eye },
              { label: "願望清單", icon: Heart },
              { label: "交易紀錄", icon: ReceiptText },
              { label: "收藏目標", icon: Target }
            ].map(({ label, icon: Icon }) => (
              <button key={label} type="button" role="menuitem" onClick={() => { setActiveTab(label); setSidebarPanel(null); }}>
                <Icon size={15} /><span>{label}</span>{activeTab === label && <Check size={14} className="sidebar-menu-check" />}
              </button>
            ))}
          </div>}
        </div>
        <div className="sidebar-label market-label">市場行情</div>
        <button className="nav-item market-link" onClick={() => setToast(
          priceSource === "tcglookup"
            ? "行情來源：TCG Price Lookup / TCGplayer（USD）。"
            : priceSource === "tcgdex"
              ? "行情來源：TCGdex / Cardmarket（EUR）。"
              : "目前顯示示意資料，尚未載入即時行情。"
        )}>
          <Activity size={17} strokeWidth={1.8} /><span>日本卡牌市場</span><span className="live-dot" />
        </button>
        <div className="sidebar-spacer" />
        <div className="market-status">
          <div className="status-icon"><ShieldCheck size={16} /></div>
          <div><strong>行情資料</strong><span>{
            priceSource === "tcglookup"
              ? "已連線 · TCG Price Lookup"
              : priceSource === "tcgdex"
                ? "已連線 · TCGdex"
                : "示意預覽"
          }</span></div>
          <span className={`status-pip ${live ? "pip-live" : ""}`} />
        </div>
        <section className="sidebar-report-section" aria-label="報表資料">
          <div className="sidebar-label report-data-label">報表資料</div>
          <button
            className={`nav-item ${activeTab === "匯出／備份" ? "nav-active" : ""}`}
            type="button"
            aria-current={activeTab === "匯出／備份" ? "page" : undefined}
            onClick={() => { setActiveTab("匯出／備份"); setMenuOpen(false); }}
          >
            <ArrowDownToLine size={17} strokeWidth={1.8} /><span>匯出／備份</span>
          </button>
          <button
            className={`nav-item ${activeTab === "月度報告" ? "nav-active" : ""}`}
            type="button"
            aria-current={activeTab === "月度報告" ? "page" : undefined}
            onClick={() => { setActiveTab("月度報告"); setMenuOpen(false); }}
          >
            <LineChart size={17} strokeWidth={1.8} /><span>月度報告</span>
          </button>
        </section>
        <div className="sidebar-menu-anchor settings-menu-anchor">
          <button
            className="nav-item settings-link"
            type="button"
            aria-haspopup="menu"
            aria-expanded={sidebarPanel === "settings"}
            aria-controls="settings-menu"
            onClick={() => setSidebarPanel((current) => current === "settings" ? null : "settings")}
          >
            <Settings size={17} strokeWidth={1.8} /><span>設定</span><ChevronDown size={14} className="sidebar-trigger-chevron" />
          </button>
          {sidebarPanel === "settings" && <div className="sidebar-dropdown bottom-dropdown settings-dropdown" id="settings-menu" role="menu" aria-label="設定選單">
            <span className="sidebar-dropdown-eyebrow">偏好設定</span>
            <strong className="sidebar-dropdown-title">顯示幣別</strong>
            <div className="currency-options" role="group" aria-label="選擇顯示幣別">
              {(["EUR", "USD", "JPY", "TWD"] as const).map((currency) => (
                <button
                  key={currency}
                  type="button"
                  className={displayCurrency === currency ? "currency-option currency-option-active" : "currency-option"}
                  aria-pressed={displayCurrency === currency}
                  onClick={() => { setDisplayCurrency(currency); setSidebarPanel(null); }}
                >
                  {currency}
                </button>
              ))}
            </div>
            <div className="sidebar-dropdown-note">
              <span className={`live-dot ${exchangeRatesLive ? "" : "sidebar-preview-dot"}`} />
              {exchangeRatesLive ? `匯率來源：${exchangeRates.source}` : "目前使用預覽匯率"}
            </div>
          </div>}
        </div>
        <div className="sidebar-menu-anchor profile-menu-anchor">
          <div className="profile-card">
            <div className="profile-avatar">K</div>
            <div className="profile-details"><strong>收藏家</strong><span>免費方案</span></div>
            <button
              className="icon-btn profile-more"
              type="button"
              aria-label="收藏家選單"
              aria-haspopup="menu"
              aria-expanded={sidebarPanel === "profile"}
              aria-controls="profile-menu"
              onClick={() => setSidebarPanel((current) => current === "profile" ? null : "profile")}
            >
              <Menu size={17} />
            </button>
          </div>
          {sidebarPanel === "profile" && <div className="sidebar-dropdown bottom-dropdown profile-dropdown" id="profile-menu" role="menu" aria-label="收藏家選單">
            <div className="profile-menu-heading"><span className="profile-avatar">K</span><span><strong>收藏家</strong><small>個人工作區 · 免費方案</small></span></div>
            <button type="button" role="menuitem" onClick={() => { setActiveTab("我的收藏"); setSidebarPanel(null); }}><Wallet size={15} /><span>我的收藏</span><small>{Object.keys(collection).length}</small></button>
            <button type="button" role="menuitem" onClick={() => { setActiveTab("願望清單"); setSidebarPanel(null); }}><Heart size={15} /><span>願望清單</span><small>{wishlistIds.length}</small></button>
            <button type="button" role="menuitem" onClick={() => { setActiveTab("降價提醒"); setSidebarPanel(null); }}><Bell size={15} /><span>價格提醒</span><small>{savedAlerts.length}</small></button>
            <button type="button" role="menuitem" onClick={() => { setActiveTab("月度報告"); setSidebarPanel(null); }}><LineChart size={15} /><span>收藏報告</span><ArrowRight size={14} className="sidebar-menu-arrow" /></button>
          </div>}
        </div>
        <button className="mobile-close" onClick={() => setMenuOpen(false)} aria-label="關閉選單"><X size={20} /></button>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb"><span>工作區</span><span className="crumb-slash">/</span><strong>{activeTab}</strong></div>
          <button className="mobile-menu" onClick={() => setMenuOpen(true)} aria-label="開啟選單"><Menu size={21} /></button>
        </header>
        <div className="workspace-navigation">
          <nav className="workspace-tabs" aria-label="工作區導覽" ref={workspaceTabsRef}>
            {navigation.map(({ label, icon: Icon }) => (
              <button
                className={activeTab === label ? "workspace-tab-active" : ""}
                key={label}
                onClick={() => {
                  setActiveTab(label);
                  setMenuOpen(false);
                }}
              >
                <Icon size={15} strokeWidth={1.8} />
                <span>{label}</span>
                {label === "降價提醒" && savedAlerts.length > 0 && <small>{savedAlerts.length}</small>}
                {label === "願望清單" && wishlistIds.length > 0 && <small>{wishlistIds.length}</small>}
              </button>
            ))}
          </nav>
          {navigation.some(({ label }) => label === activeTab) && (
            <div className="workspace-tabs-scroll-control">
              <input
                type="range"
                min="0"
                max={workspaceScroll.max}
                value={Math.min(workspaceScroll.position, workspaceScroll.max)}
                aria-label="左右拖曳工作區分頁"
                onChange={(event) => {
                  const tabs = workspaceTabsRef.current;
                  const buttons = tabs ? Array.from(tabs.querySelectorAll<HTMLButtonElement>("button")) : [];
                  const tabsBounds = tabs?.getBoundingClientRect();
                  const tabsStyle = tabs ? window.getComputedStyle(tabs) : null;
                  const leftPadding = Number.parseFloat(tabsStyle?.paddingLeft ?? "0") || 0;
                  const targetPosition = Number(event.currentTarget.value);
                  const selectedIndex = buttons.reduce((closestIndex, button, index) => {
                    const position = button.getBoundingClientRect().left - (tabsBounds?.left ?? 0)
                      + (tabs?.scrollLeft ?? 0) - leftPadding + button.offsetWidth / 2;
                    const closestButton = buttons[closestIndex];
                    const closestPosition = closestButton.getBoundingClientRect().left - (tabsBounds?.left ?? 0)
                      + (tabs?.scrollLeft ?? 0) - leftPadding + closestButton.offsetWidth / 2;
                    return Math.abs(position - targetPosition) < Math.abs(closestPosition - targetPosition)
                      ? index
                      : closestIndex;
                  }, 0);
                  const selectedNavigation = navigation[selectedIndex];
                  if (selectedNavigation) {
                    setActiveTab(selectedNavigation.label);
                    setMenuOpen(false);
                  }
                }}
              />
            </div>
          )}
        </div>

        <div className="content">
          {activeTab === "總覽" && <>
          <div className="welcome-row">
            <div>
              <div className="eyebrow"><span className="live-dot" /> 日本寶可夢卡牌市場 <span className="eyebrow-divider">/</span> {new Date().toLocaleDateString("zh-TW", { month: "long", day: "numeric", year: "numeric" })}</div>
              <h1>收藏卡牌，<em>一目了然。</em></h1>
              <p className="page-description">追蹤每張卡牌的行情，掌握收藏價值變化。</p>
              <div className="hero-collectible" aria-hidden="true">
                <span className="hero-pokeball"><span /></span>
                <span className="hero-flame"><Flame size={17} fill="currentColor" /></span>
                <span>和小火龍一起收藏</span>
              </div>
            </div>
            <div className="welcome-actions">
              <button className="button-secondary hero-action hero-action-catalog" onClick={() => setActiveTab("卡牌圖鑑")}><Search size={18} /><span><strong>瀏覽卡牌</strong><small>探索卡牌圖鑑</small></span></button>
              <button className="button-dark hero-action hero-action-collection" onClick={() => setActiveTab("我的收藏")}><Wallet size={18} /><span><strong>查看收藏</strong><small>管理你的卡冊</small></span></button>
            </div>
            <div className="hero-card-stack" aria-hidden="true">
              <span className="hero-card hero-card-back" />
              <span className="hero-card hero-card-front"><span className="hero-card-spark"><Sparkles size={18} /></span></span>
              <span className="hero-pokeball hero-pokeball-large"><span /></span>
              <span className="hero-level">LV. {valuation.totalItems}</span>
            </div>
          </div>

          {recentCards.length > 0 && (
            <section className="recent-panel" aria-labelledby="recent-heading">
              <div className="recent-heading">
                <div><span className="section-eyebrow">繼續探索</span><h2 id="recent-heading">最近瀏覽</h2></div>
                <button onClick={() => {
                  setRecentCardIds([]);
                  localStorage.removeItem(recentCardsKey);
                  setToast("已清除最近瀏覽紀錄。");
                }}>清除紀錄</button>
              </div>
              <div className="recent-list">
                {recentCards.map((card) => (
                  <button className="recent-card" key={card.id} onClick={() => setSelectedCard(card)}>
                    <CardArt card={card} className="recent-card-art" />
                    <span><strong>{cardName(card)}</strong><small>{card.setId} · {money(card.marketPrice, card.currency, displayCurrency, false, exchangeRates)}</small></span>
                    <ArrowRight size={14} />
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="stats-grid" aria-label="收藏統計">
            <article className="stat-card stat-primary">
              <div className="stat-top"><span className="stat-label">收藏估值</span><span className="stat-icon mint-icon"><Wallet size={16} /></span></div>
              <div className="stat-value">{money(valuation.total, "EUR", displayCurrency, true, exchangeRates)}</div>
              <div className="stat-foot"><span className={`change-pill ${periodChange < 0 ? "negative" : ""}`}>{periodChange < 0 ? <TrendingDown size={13} /> : <TrendingUp size={13} />}{periodChangePercent >= 0 ? "+" : ""}{periodChangePercent.toFixed(2)}%</span><span>較近 {periodDays} 天</span></div>
              <span className="stat-decoration">01</span>
            </article>
            <article className="stat-card">
              <div className="stat-top"><span className="stat-label">收藏張數</span><span className="stat-icon peach-icon"><Layers3 size={16} /></span></div>
              <div className="stat-value">{valuation.totalItems.toString().padStart(2, "0")}<span className="stat-unit"> 張</span></div>
              <div className="stat-foot"><span className="stat-soft">涵蓋 {new Set(ownedCards.map(({ card }) => card.setId)).size} 個系列</span><span className="foot-dot" /> <span>{ownedCards.length} 種卡牌</span></div>
              <span className="stat-decoration">02</span>
            </article>
            <article className="stat-card">
              <div className="stat-top"><span className="stat-label">近 {periodDays} 天變化</span><span className="stat-icon lilac-icon"><LineChart size={16} /></span></div>
              <div className="stat-value">{money(Math.abs(periodChange), "EUR", displayCurrency, true, exchangeRates)}</div>
              <div className="stat-foot"><span className={`change-pill ${periodChange < 0 ? "negative" : ""}`}>{periodChange < 0 ? <ArrowDownRight size={13} /> : <ArrowUpRight size={13} />}{periodChangePercent >= 0 ? "+" : ""}{periodChangePercent.toFixed(2)}%</span><span>收藏估值變化</span></div>
              <span className="stat-decoration">03</span>
            </article>
            <article className="stat-card">
              <div className="stat-top"><span className="stat-label">最高快取單卡</span><span className="stat-icon yellow-icon"><Star size={16} /></span></div>
              <div className="stat-value stat-card-name">{mostValuableCards[0] ? cardName(mostValuableCards[0]) : "—"}</div>
              <div className="stat-foot">
                <span className="stat-soft">{mostValuableCards[0]
                  ? money(mostValuableCards[0].marketPrice, mostValuableCards[0].currency, displayCurrency, true, exchangeRates)
                  : "尚無有價快取"}
                </span>
                <span>{pricedCacheCount} 張已查價</span>
              </div>
              <span className="stat-decoration">04</span>
            </article>
          </section>

          <section className="dashboard-grid">
            <article className="panel portfolio-panel">
              <div className="panel-heading">
                <div><span className="section-eyebrow">單一卡牌收藏趨勢</span><h2>估值走勢 <span className="heading-dot" /></h2></div>
                <div className="trend-heading-tools">
                  <div className="chart-controls" role="group" aria-label="圖表區間">
                    {["7D", "30D", "90D"].map((range) => (
                      <button className={historyRange === range ? "range-active" : ""} key={range} onClick={() => setHistoryRange(range)}>{range}</button>
                    ))}
                  </div>
                  {selectedTrendEntry ? (
                    <div className="trend-card-picker">
                      <select
                        aria-label="選擇估值走勢卡牌"
                        value={selectedTrendEntry.card.id}
                        onChange={(event) => setSelectedTrendCardId(event.target.value)}
                      >
                        {ownedCards.map(({ card, quantity }) => (
                          <option key={card.id} value={card.id}>
                            {cardName(card)} × {quantity}
                          </option>
                        ))}
                      </select>
                      <CardArt card={selectedTrendEntry.card} className="trend-picker-art" />
                    </div>
                  ) : null}
                </div>
              </div>
              <div className="chart-current">
                <strong>{selectedTrendValue === null
                  ? "—"
                  : money(selectedTrendValue, displayCurrency, displayCurrency, true, exchangeRates)}
                </strong>
                <span className={`chart-change ${selectedTrendChange < 0 ? "negative" : ""}`}>
                  {selectedTrendChangePercent === null
                    ? "—"
                    : <>
                      {selectedTrendChange < 0 ? <ArrowDownRight size={14} /> : <TrendingUp size={14} />}
                      {selectedTrendChangePercent >= 0 ? "+" : ""}{selectedTrendChangePercent.toFixed(2)}%
                    </>}
                </span>
                <span className="chart-period">近 {periodDays} 天</span>
              </div>
              <AreaChart
                points={selectedTrendHistory}
                displayCurrency={displayCurrency}
                rates={exchangeRates}
                title={selectedTrendCard ? cardName(selectedTrendCard) : "收藏卡牌"}
                emptyMessage={selectedTrendHistoryLoading
                  ? "正在載入這張卡的行情走勢…"
                  : selectedTrendCard
                    ? "這張卡暫無可用行情資料。"
                    : "加入收藏卡牌後，即可查看單卡估值走勢。"}
              />
              <div className="chart-legend">
                <span><span className="legend-line" />
                  {selectedTrendEntry
                    ? `${cardName(selectedTrendEntry.card)} × ${selectedTrendEntry.quantity}`
                    : "選取收藏項目"}
                </span>
                <span>{selectedTrendHistoryIsPreview ? "示意趨勢" : "D1 歷史行情"} · {displayCurrency}</span>
              </div>
            </article>

            <article className="panel movers-panel">
              <div className="panel-heading movers-heading">
                <div><span className="section-eyebrow">已查詢行情監控</span><h2>最高市價卡牌</h2></div>
                <button className="more-button" onClick={() => setActiveTab("卡牌圖鑑")}>瀏覽圖鑑 <ArrowRight size={14} /></button>
              </div>
              <div className="movers-list">
                {loadingValuableCards ? <div className="movers-empty">正在整理本機已快取行情…</div> : null}
                {!loadingValuableCards && mostValuableCards.length === 0 ? (
                  <div className="movers-empty">目前沒有已快取的有價卡。先瀏覽或搜尋圖鑑，排行會隨查詢逐步累積。</div>
                ) : null}
                {!loadingValuableCards && mostValuableCards.map((card, index) => (
                  <button className="mover-row" key={card.id} onClick={() => setSelectedCard(card)}>
                    <span className={`mover-rank ${index === 0 ? "rank-top" : ""}`}>{String(index + 1).padStart(2, "0")}</span>
                    <CardArt card={card} className="mover-art" />
                    <span className="mover-info"><strong>{cardName(card)}</strong><small>{card.setId} · {rarityName(card.rarity)}</small></span>
                    <span className="mover-price">{money(card.marketPrice, card.currency, displayCurrency, true, exchangeRates)}</span>
                  </button>
                ))}
              </div>
              <div className="market-note"><Clock3 size={13} /><span>僅排行本機已快取資料</span><span className="market-note-dot" /><span>{pricedCacheCount} 張有價卡</span></div>
            </article>
          </section>
          </>}

          {activeTab === "我的收藏" && <div className="page-intro">
            <span className="section-eyebrow">你的專屬卡冊</span>
            <h1>我的收藏，<em>好好珍藏。</em></h1>
            <p className="page-description">管理持有卡牌、追蹤估值，讓每份心頭好都有自己的位置。</p>
          </div>}
          {activeTab === "我的收藏" && <section className="panel collection-panel collection-page-panel" id="collection">
            <div className="panel-heading collection-heading">
              <div><span className="section-eyebrow">我的收藏</span><h2>收藏清單 <span className="count-badge">{ownedCards.length}</span></h2></div>
              <div className="collection-tools">
                <label className="table-search"><Search size={15} /><input value={collectionSearch} onChange={(event) => setCollectionSearch(event.target.value)} placeholder="搜尋我的收藏…" /><kbd>⌘ K</kbd></label>
                <button className={`filter-button ${collectionFilterOpen ? "filter-button-active" : ""}`} aria-expanded={collectionFilterOpen} onClick={() => setCollectionFilterOpen((open) => !open)}><ListFilter size={15} /><span>篩選</span><ChevronDown size={13} /></button>
                <button className="icon-btn export-button" title="匯出收藏清單 CSV" onClick={() => {
                  const rows = [["卡牌名稱", "卡牌編號", "持有數量", `單張價格 (${displayCurrency})`], ...ownedCards.map(({ card, quantity }) => [cardName(card), card.id, String(quantity), String(amountIn(card.marketPrice ?? 0, card.currency, displayCurrency, exchangeRates))])];
                  const link = document.createElement("a");
                  link.href = URL.createObjectURL(new Blob([rows.map((row) => row.map((field) => `"${field.replaceAll('"', '""')}"`).join(",")).join("\n")], { type: "text/csv;charset=utf-8" }));
                  link.download = "cardex-收藏清單.csv";
                  link.click();
                  URL.revokeObjectURL(link.href);
                }}><ArrowDownToLine size={16} /></button>
              </div>
            </div>
            {collectionFilterOpen && (
              <div className="collection-filter-bar" aria-label="收藏篩選與排序">
                <label>稀有度
                  <select value={collectionRarity} onChange={(event) => setCollectionRarity(event.target.value)}>
                    <option value="">全部稀有度</option>
                    {[...new Set(ownedCards.map(({ card }) => card.rarity).filter(Boolean))].sort().map((rarity) => (
                      <option key={rarity} value={rarity}>{rarityName(rarity)}</option>
                    ))}
                  </select>
                </label>
                <label>排序
                  <select value={collectionSort} onChange={(event) => setCollectionSort(event.target.value)}>
                    <option value="name">卡牌名稱</option>
                    <option value="value">估值由高到低</option>
                    <option value="quantity">持有張數</option>
                  </select>
                </label>
                <button className="button-secondary" onClick={() => { setCollectionRarity(""); setCollectionSort("name"); setCollectionFilterOpen(false); }}>清除篩選</button>
              </div>
            )}
            {ownedCards.length > 0 ? (
              <div className="table-scroll">
                <table className="collection-table">
                  <thead><tr><th>卡牌名稱</th><th>系列</th><th>稀有度</th><th>持有數量</th><th>市場價格</th><th>估值</th><th /></tr></thead>
                  <tbody>
                    {filteredOwnedCards.map(({ card, quantity }) => (
                      <tr key={card.id} onClick={() => setSelectedCard(card)}>
                        <td><div className="table-card"><CardArt card={card} className="table-art" /><span><strong>{cardName(card)}</strong><small>{card.nameJa} <span>·</span> {card.id}</small></span></div></td>
                        <td><span className="set-tag">{cardSetName(card)}</span></td>
                        <td><span className="rarity-text">{rarityName(card.rarity) || "—"}</span></td>
                        <td><div className="quantity-control" onClick={(event) => event.stopPropagation()}>
                          <button aria-label={`移除一張${cardName(card)}`} onClick={() => updateCollection(card.id, -1)}><Minus size={11} /></button>
                          <span>{quantity}</span>
                          <button aria-label={`新增一張${cardName(card)}`} onClick={() => updateCollection(card.id, 1)}><Plus size={11} /></button>
                        </div></td>
                        <td><strong className="table-price">{money(card.marketPrice, card.currency, displayCurrency, false, exchangeRates)}</strong><small className="price-source">每張</small></td>
                        <td><strong className="table-price">{money((card.marketPrice ?? 0) * quantity, card.currency, displayCurrency, false, exchangeRates)}</strong></td>
                        <td><button className="row-alert" title="設定價格提醒" aria-label={`為${cardName(card)}設定價格提醒`} onClick={(event) => { event.stopPropagation(); setAlertCard(card); }}><Bell size={15} /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-collection"><Layers3 size={23} /><strong>收藏清單已準備好，加入第一張卡牌吧！</strong><span>從卡牌圖鑑加入卡牌，即可開始追蹤收藏估值。</span><button className="button-secondary" onClick={() => setActiveTab("卡牌圖鑑")}>瀏覽卡牌 <ArrowRight size={14} /></button></div>
            )}
            <div className="collection-footer"><span>顯示 <strong>{filteredOwnedCards.length} / {ownedCards.length}</strong> 張收藏卡牌</span><span>估值未包含運費、鑑定與賣家手續費。</span></div>
          </section>}

          {activeTab === "卡牌圖鑑" && <div className="page-intro">
            <span className="section-eyebrow">探索下一張心頭好</span>
            <h1>寶可夢卡牌，<em>等你發現。</em></h1>
            <p className="page-description">搜尋全系列卡牌、查看行情，遇見你的下一張珍藏。</p>
          </div>}
          {activeTab === "卡牌圖鑑" && <section className="catalog-section" id="catalog">
            <div className="catalog-heading">
              <div><span className="section-eyebrow">探索你的下一張珍藏</span><h2>寶可夢卡牌圖鑑<span className="heading-dot" /></h2><p>瀏覽全系列卡牌、查看行情，打造專屬收藏。</p></div>
              <button className="catalog-search-button" onClick={() => document.getElementById("catalog-search")?.focus()}><Search size={15} /> 搜尋圖鑑 <kbd>⌘ K</kbd></button>
            </div>
            <div className="catalog-toolbar">
              <div className="catalog-filters">
                <button className={`filter-chip ${!search && !selectedSet && !sortByPrice ? "filter-chip-active" : ""}`} onClick={() => { setSearch(""); setSelectedSet(""); setSortByPrice(false); }}>全部卡牌<span className="chip-count">{catalogTotal}</span></button>
                <label className={`filter-chip set-filter-chip ${selectedSet ? "filter-chip-active" : ""}`}><span>系列</span><select value={selectedSet} onChange={(event) => { setSelectedSet(event.target.value); setSortByPrice(false); }}><option value="">全部系列</option>{sets.map((set) => <option key={set.id} value={set.id}>{set.nameZh || set.name} · {set.cardCount}</option>)}</select></label>
                <button className={`filter-chip ${search === "Art Rare" ? "filter-chip-active" : ""}`} onClick={() => { setSearch("Art Rare"); setSortByPrice(false); }}>插畫卡</button>
                <button className={`filter-chip ${sortByPrice ? "filter-chip-active" : ""}`} onClick={() => { setSearch(""); setSelectedSet(""); setSortByPrice(true); }}>有價卡優先</button>
              </div>
              <label className="catalog-search"><Search size={15} /><input id="catalog-search" value={search} onChange={(event) => { setSearch(event.target.value); setSortByPrice(false); }} placeholder="搜尋卡牌名稱或編號…" /></label>
            </div>
            <div className="card-grid">
              {showcaseCards.map((card, index) => (
                <article className="catalog-card" key={card.id}>
                  <button className="catalog-image-button" aria-label={`查看${cardName(card)}`} onClick={() => setSelectedCard(card)}><CardArt card={card} className={`catalog-art art-${index}`} /><span className="catalog-image-shade" /><span className="image-action"><ArrowRight size={17} /></span><span className="card-number">{card.id}</span></button>
                  <div className="catalog-card-info">
                    <div className="catalog-card-main"><div><span className="catalog-set">{card.setId} <span>·</span> {rarityName(card.rarity)}</span><button className="catalog-card-title" onClick={() => setSelectedCard(card)}>{cardName(card)}<span>{card.nameJa}</span></button></div><button className="bookmark-button" aria-label={`將${cardName(card)}加入收藏`} onClick={() => updateCollection(card.id, 1)}><Plus size={16} /></button></div>
                    <div className="catalog-price-row"><div><span className="catalog-price-label">市場價格</span><strong>{money(card.marketPrice, card.currency, displayCurrency, false, exchangeRates)}</strong></div><button className="catalog-alert" title="設定價格提醒" onClick={() => setAlertCard(card)}><Bell size={15} /></button></div>
                  </div>
                </article>
              ))}
            </div>
            {showcaseCards.length === 0 && <div className="no-results"><Search size={19} /><span>找不到符合「{search}」的卡牌，請嘗試其他名稱、系列或編號。</span><button onClick={() => { setSearch(""); setSelectedSet(""); }}>清除搜尋</button></div>}
            <div className="catalog-bottom"><span>目前顯示 <strong>{showcaseCards.length}</strong> 張 <span className="catalog-total">· 共 {matchingCatalogTotal} 張卡牌，其中 {matchingPricedCount} 張有行情</span></span>{showcaseCards.length < visibleCards.length && <button onClick={loadMoreCards}>載入更多卡牌 <ArrowRight size={15} /></button>}</div>
          </section>}
          {activeTab === "願望清單" && <section className="feature-page">
            <div className="page-intro"><span className="section-eyebrow">下一批想入手的卡牌</span><h1>願望清單，<em>先收藏心願。</em></h1><p className="page-description">在卡牌詳情中加入願望清單，方便隨時追蹤目標卡。</p></div>
            <section className="panel feature-panel">
              <div className="panel-heading feature-heading"><div><span className="section-eyebrow">我的願望</span><h2>想入手卡牌 <span className="count-badge">{wishlistIds.length}</span></h2></div></div>
              {wishlistIds.length > 0 ? (
                <div className="wishlist-grid">
                  {wishlistIds.map((id) => {
                    const card = cardMap.get(id) ?? demoCards.find((candidate) => candidate.id === id);
                    return card ? (
                      <article className="wishlist-card" key={id}>
                        <CardArt card={card} className="wishlist-art" />
                        <div><strong>{cardName(card)}</strong><span>{card.setId} · {money(card.marketPrice, card.currency, displayCurrency, false, exchangeRates)}</span></div>
                        <button className="row-alert" title="移除願望" onClick={() => toggleWishlist(id)}><Heart size={16} fill="currentColor" /></button>
                      </article>
                    ) : null;
                  })}
                </div>
              ) : (
                <div className="empty-feature"><Heart size={24} /><strong>願望清單目前是空的</strong><span>從卡牌詳情加入想蒐集的卡牌。</span><button className="button-secondary" onClick={() => setActiveTab("卡牌圖鑑")}>瀏覽卡牌 <ArrowRight size={14} /></button></div>
              )}
            </section>
          </section>}

          {activeTab === "交易紀錄" && <section className="feature-page">
            <div className="page-intro"><span className="section-eyebrow">買賣與交換紀錄</span><h1>交易紀錄，<em>價格有據可查。</em></h1><p className="page-description">記錄每次買入、賣出或交換，建立個人交易史。</p></div>
            <section className="panel feature-panel">
              <div className="panel-heading feature-heading"><div><span className="section-eyebrow">新增交易</span><h2>交易資料</h2></div></div>
              <form className="trade-form" onSubmit={addTrade}>
                <label>卡牌<select value={tradeCardId} onChange={(event) => setTradeCardId(event.target.value)} required><option value="">選擇卡牌</option>{cards.map((card) => <option key={card.id} value={card.id}>{cardName(card)} · {card.id}</option>)}</select></label>
                <label>類型<select value={tradeKind} onChange={(event) => setTradeKind(event.target.value as TradeRecord["kind"])}><option>買入</option><option>賣出</option><option>交換</option></select></label>
                <label>數量<input type="number" min="1" step="1" value={tradeQuantity} onChange={(event) => setTradeQuantity(event.target.value)} /></label>
                <label>價格 ({displayCurrency})<input type="number" min="0" step="0.01" required value={tradePrice} onChange={(event) => setTradePrice(event.target.value)} /></label>
                <label className="trade-note">備註<input value={tradeNote} onChange={(event) => setTradeNote(event.target.value)} placeholder="卡況、賣家或交易方式" /></label>
                <button className="button-dark" type="submit"><Plus size={15} /> 新增紀錄</button>
              </form>
              {trades.length > 0 ? (
                <div className="trade-list">
                  {trades.map((trade) => {
                    const card = cardMap.get(trade.cardId);
                    return <article className="trade-row" key={trade.id}><span className={`trade-kind trade-${trade.kind}`}>{trade.kind}</span><div><strong>{card ? cardName(card) : trade.cardId}</strong><small>{trade.date} · 數量 {trade.quantity}{trade.note ? ` · ${trade.note}` : ""}</small></div><strong>{money(trade.price * trade.quantity, trade.currency, displayCurrency, false, exchangeRates)}</strong><button className="saved-alert-delete" title="刪除紀錄" onClick={() => setTrades((current) => current.filter((item) => item.id !== trade.id))}><Trash2 size={15} /></button></article>;
                  })}
                </div>
              ) : <div className="empty-feature"><ReceiptText size={24} /><strong>尚無交易紀錄</strong><span>新增第一次買入、賣出或交換紀錄。</span></div>}
            </section>
          </section>}

          {activeTab === "稀有度篩選" && <section className="feature-page">
            <div className="page-intro"><span className="section-eyebrow">完整卡牌圖鑑</span><h1>稀有度篩選，<em>找到稀有心頭好。</em></h1><p className="page-description">獨立載入完整圖鑑，不受搜尋或系列篩選影響。</p></div>
            <section className="panel feature-panel">
              <div className="panel-heading feature-heading rarity-heading">
                <div><span className="section-eyebrow">篩選條件</span><h2>稀有卡搜尋 <span className="count-badge">{filteredRarityCards.length}</span></h2></div>
                <label className="rarity-select"><ListFilter size={15} /><select value={rarityFilter} onChange={(event) => { setRarityFilter(event.target.value); setRarityVisibleCount(24); }}><option value="">全部稀有度</option>{rarityOptions.map((rarity) => <option key={rarity} value={rarity}>{rarityName(rarity)}</option>)}</select></label>
              </div>
              <div className="rarity-list-meta">
                <span>目前顯示 <strong>{visibleRarityCards.length}</strong> / <strong>{filteredRarityCards.length}</strong> 張</span>
                <span>圖鑑載入 <strong>{rarityCards.length}</strong> / <strong>{rarityTotal}</strong></span>
              </div>
              {rarityLoadError && <div className="rarity-load-error" role="status"><span>圖鑑載入未完成，暫時顯示已取得的卡牌。</span><button onClick={() => { setRarityLoaded(false); setRarityReload((count) => count + 1); }}>重試載入</button></div>}
              {visibleRarityCards.length > 0 && <div className="rarity-grid">
                {visibleRarityCards.map((card) => (
                  <button className="rarity-card" key={card.id} onClick={() => setSelectedCard(card)}><CardArt card={card} className="rarity-art" /><span><strong>{cardName(card)}</strong><small>{rarityName(card.rarity)} · {card.setId}</small></span><ArrowRight size={14} /></button>
                ))}
              </div>}
              {visibleRarityCards.length === 0 && (
                <div className="rarity-empty">
                  {rarityLoading
                    ? <><span className="rarity-loading-indicator" /><strong>正在載入完整卡牌圖鑑</strong><span>已載入 {rarityCards.length} / {rarityTotal} 張</span></>
                    : <><strong>{rarityFilter ? "沒有符合的卡牌" : "目前沒有可顯示的卡牌"}</strong><span>{rarityFilter ? "試試其他稀有度，或清除篩選條件。" : "請稍後重試，或檢查 API 連線。"}</span>{rarityFilter && <button className="button-secondary" onClick={() => setRarityFilter("")}>清除篩選</button>}</>}
                </div>
              )}
              {(rarityVisibleCount < filteredRarityCards.length || rarityHasMore) && <div className="rarity-more"><button className="button-secondary" onClick={() => void loadMoreRarityCards()} disabled={rarityLoadingMore}>{rarityLoadingMore ? "載入中…" : rarityVisibleCount < filteredRarityCards.length ? "顯示更多已載入卡牌" : "載入下一批卡牌"} <ArrowRight size={14} /></button></div>}
            </section>
          </section>}

          {activeTab === "價格排行榜" && <section className="feature-page">
            <div className="page-intro"><span className="section-eyebrow">已查詢高價行情</span><h1>價格排行榜，<em>發現珍稀高價卡。</em></h1><p className="page-description">依本機已快取卡牌市場價格排序。</p></div>
            <section className="panel feature-panel ranking-panel">
              <div className="panel-heading feature-heading"><div><span className="section-eyebrow">本機已快取排行</span><h2>市價最高卡牌 <span className="count-badge">{rankingTotal}</span></h2></div></div>
              <div className="ranking-meta">
                <span>目前顯示 <strong>{visibleRankingCards.length}</strong> / <strong>{rankingTotal}</strong> 張有價卡</span>
                <span>已載入行情 <strong>{rankingCards.length}</strong> 張</span>
                <span>由高至低排序</span>
              </div>
              {rankingLoadError && <div className="ranking-load-error" role="status"><span>排行榜載入未完成，已顯示目前取得的資料。</span><button onClick={() => { setRankingLoaded(false); setRankingReload((count) => count + 1); }}>重試載入</button></div>}
              <div className="ranking-list">{visibleRankingCards.map((card, index) => <button className="ranking-row" key={card.id} onClick={() => setSelectedCard(card)}><span className="ranking-number">{String(index + 1).padStart(2, "0")}</span><CardArt card={card} className="ranking-art" /><div><strong>{cardName(card)}</strong><small>{card.setId} · {rarityName(card.rarity)}</small></div><strong className="ranking-price">{money(card.marketPrice, card.currency, displayCurrency, false, exchangeRates)}</strong><ArrowRight size={15} /></button>)}</div>
              {rankingVisibleCount < rankingCards.length && <div className="ranking-more"><button className="button-secondary" onClick={() => setRankingVisibleCount((count) => count + 50)}>載入更多排行 <ArrowRight size={14} /></button></div>}
              {rankingLoading && <div className="ranking-status">正在載入完整價格排行…</div>}
              {rankingCards.length === 0 && !rankingLoading && <div className="empty-feature"><Trophy size={24} /><strong>目前沒有可排名的卡牌</strong><span>瀏覽卡牌後，已查詢價格會出現在排行榜。</span></div>}
            </section>
          </section>}

          {activeTab === "收藏目標" && <section className="feature-page">
            <div className="page-intro"><span className="section-eyebrow">為蒐集旅程設定終點</span><h1>收藏目標，<em>一步一步達成。</em></h1><p className="page-description">建立卡牌系列、張數或稀有卡蒐集目標。</p></div>
            <section className="panel feature-panel">
              <div className="panel-heading feature-heading"><div><span className="section-eyebrow">建立目標</span><h2>我的目標</h2></div></div>
              <form className="goal-form" onSubmit={addGoal}><label>目標名稱<input required value={goalName} onChange={(event) => setGoalName(event.target.value)} placeholder="例如：完成 151 系列" /></label><label>系列<select value={goalSetId} onChange={(event) => setGoalSetId(event.target.value)}><option value="">全部系列</option>{sets.map((set) => <option key={set.id} value={set.id}>{set.nameZh || set.name}</option>)}</select></label><label>目標張數<input type="number" min="1" value={goalTarget} onChange={(event) => setGoalTarget(event.target.value)} /></label><button className="button-dark" type="submit"><Target size={15} /> 建立目標</button></form>
              {goals.length > 0 ? <div className="goal-list">{goals.map((goal) => {
                const current = goal.setId ? ownedCards.filter(({ card }) => card.setId === goal.setId).reduce((sum, { quantity }) => sum + quantity, 0) : valuation.totalItems;
                const percent = Math.min(100, (current / goal.target) * 100);
                return <article className="goal-row" key={goal.id}><div><span className="goal-icon"><Target size={17} /></span><span><strong>{goal.name}</strong><small>{goal.setId || "全部收藏"} · {current} / {goal.target} 張</small></span></div><div className="goal-progress"><span style={{ width: `${percent}%` }} /></div><button className="saved-alert-delete" onClick={() => setGoals((currentGoals) => currentGoals.filter((item) => item.id !== goal.id))}><Trash2 size={15} /></button></article>;
              })}</div> : <div className="empty-feature"><Target size={24} /><strong>還沒有收藏目標</strong><span>設定第一個卡冊或系列目標。</span></div>}
            </section>
          </section>}

          {activeTab === "匯出／備份" && <section className="feature-page">
            <div className="page-intro"><span className="section-eyebrow">資料保護中心</span><h1>匯出／備份，<em>收藏資料不遺失。</em></h1><p className="page-description">備份收藏、願望清單、交易紀錄、目標與提醒。</p></div>
            <section className="panel feature-panel backup-panel">
              <div className="backup-grid"><article><span className="backup-icon"><ArrowDownToLine size={22} /></span><h2>匯出完整備份</h2><p>下載 JSON 檔案，可在這台裝置或其他瀏覽器中匯入。</p><button className="button-dark" onClick={exportBackup}>下載備份 <ArrowDownToLine size={15} /></button></article><article><span className="backup-icon"><Upload size={22} /></span><h2>匯入備份資料</h2><p>選擇先前匯出的 Cardex JSON 備份檔案。</p><label className="button-secondary backup-upload">選擇檔案 <Upload size={15} /><input type="file" accept="application/json,.json" onChange={(event) => { const file = event.target.files?.[0]; if (file) importBackup(file); event.target.value = ""; }} /></label></article></div>
            </section>
          </section>}

          {activeTab === "月度報告" && <section className="feature-page">
            <div className="page-intro"><span className="section-eyebrow">每月收藏回顧</span><h1>月度報告，<em>看見收藏成長。</em></h1><p className="page-description">根據目前估值、持有張數與交易紀錄整理本月摘要。</p></div>
            <section className="stats-grid report-stats"><article className="stat-card"><div className="stat-top"><span className="stat-label">本月收藏估值</span><span className="stat-icon mint-icon"><Wallet size={16} /></span></div><div className="stat-value">{money(valuation.total, "EUR", displayCurrency, true, exchangeRates)}</div><div className="stat-foot"><span className="change-pill">{periodChangePercent >= 0 ? "+" : ""}{periodChangePercent.toFixed(2)}%</span><span>近 {periodDays} 天變化</span></div></article><article className="stat-card"><div className="stat-top"><span className="stat-label">持有卡牌</span><span className="stat-icon peach-icon"><Layers3 size={16} /></span></div><div className="stat-value">{valuation.totalItems} 張</div><div className="stat-foot">{ownedCards.length} 種卡牌</div></article><article className="stat-card"><div className="stat-top"><span className="stat-label">交易筆數</span><span className="stat-icon lilac-icon"><ReceiptText size={16} /></span></div><div className="stat-value">{trades.length} 筆</div><div className="stat-foot">買入／賣出／交換</div></article></section>
            <section className="panel feature-panel report-panel"><div className="panel-heading feature-heading"><div><span className="section-eyebrow">本月摘要</span><h2>收藏概況</h2></div></div><div className="report-lines"><div><span>願望清單卡牌</span><strong>{wishlistIds.length} 張</strong></div><div><span>收藏目標</span><strong>{goals.length} 個</strong></div><div><span>涵蓋系列</span><strong>{new Set(ownedCards.map(({ card }) => card.setId)).size} 個</strong></div><div><span>價格提醒</span><strong>{savedAlerts.length} 個</strong></div></div></section>
          </section>}

          {activeTab === "降價提醒" && <section className="alerts-page">
            <div className="page-intro">
              <span className="section-eyebrow">價格追蹤中心</span>
              <h1>喜歡的卡牌，<em>好價不錯過。</em></h1>
              <p className="page-description">設定目標價格，行情達標時就會收到通知。</p>
            </div>
            <div className="alerts-banner">
              <span className="alerts-banner-icon"><Bell size={20} /></span>
              <div><strong>把握入手好時機</strong><span>從圖鑑或收藏清單的鈴鐺按鈕，為卡牌建立價格提醒。</span></div>
              <button className="button-dark" onClick={() => setActiveTab("卡牌圖鑑")}><Search size={15} /> 前往圖鑑</button>
            </div>
            <section className="panel saved-alerts">
              <div className="panel-heading saved-alerts-heading">
                <div><span className="section-eyebrow">追蹤中的卡牌</span><h2>我的價格提醒 <span className="count-badge">{savedAlerts.length}</span></h2></div>
              </div>
              {savedAlerts.length > 0 ? (
                <div className="saved-alert-list">
                  {savedAlerts.map((alert, index) => {
                    const card = cardMap.get(alert.cardId) ?? demoCards.find((candidate) => candidate.id === alert.cardId);
                    return (
                      <article className="saved-alert-item" key={`${alert.cardId}-${index}`}>
                        {card ? <CardArt card={card} className="saved-alert-art" /> : <span className="saved-alert-placeholder"><Bell size={17} /></span>}
                        <div className="saved-alert-card">
                          <strong>{card ? cardName(card) : alert.cardId}</strong>
                          <span>{card ? `${card.setId} · ${rarityName(card.rarity)}` : "卡牌價格追蹤"}</span>
                        </div>
                        <div className="saved-alert-target"><span>低於此價格通知</span><strong>{money(alert.targetPrice, alert.currency, displayCurrency, false, exchangeRates)}</strong></div>
                        <span className="saved-alert-status"><span /> 已設定</span>
                        <button className="saved-alert-delete" title="刪除價格提醒" aria-label={`刪除${card ? cardName(card) : alert.cardId}的價格提醒`} onClick={() => deleteAlert(index)}><Trash2 size={15} /></button>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="empty-alerts"><span className="empty-pokeball"><span /></span><strong>目前還沒有價格提醒</strong><span>看到喜歡的卡牌？設定目標價格，幫自己留意行情。</span><button className="button-secondary" onClick={() => setActiveTab("卡牌圖鑑")}>探索卡牌圖鑑 <ArrowRight size={14} /></button></div>
              )}
            </section>
          </section>}
          <footer className="site-footer"><span>© 2026 CARDEX <span className="footer-dot">·</span> 為熱愛收藏的你而打造</span><span>獨立收藏工具，與任天堂及寶可夢公司無隸屬關係。</span><button onClick={() => setToast("卡牌市場估值僅供參考，非金融或投資建議。")}>關於市場估值 <ExternalLink size={12} /></button></footer>
        </div>
      </main>

      {menuOpen && <button className="sidebar-overlay" aria-label="關閉選單" onClick={() => setMenuOpen(false)} />}
      {selectedCard && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedCard(null); }}>
          <section className="card-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <button className="modal-close" aria-label="關閉" onClick={() => setSelectedCard(null)}><X size={18} /></button>
            <CardArt card={selectedCard} className="modal-art" />
            <span className="section-eyebrow">{cardSetName(selectedCard)} · {rarityName(selectedCard.rarity)}</span>
            <h2 id="modal-title">{cardName(selectedCard)}</h2><p className="modal-name-ja">{selectedCard.nameJa} · {selectedCard.id}</p>
            <div className="modal-price"><span>市場價格</span><strong>{money(selectedCard.marketPrice, selectedCard.currency, displayCurrency, false, exchangeRates)}</strong><small>{selectedCard.source} · 參考行情</small></div>
            {selectedCard.details ? (
              <div className="card-details">
                {selectedCard.detailsLanguage === "ja" && <p className="details-language-note">此卡尚無繁體中文資料，以下顯示日文原始資料。</p>}
                <div className="details-tags">
                  {selectedCard.details.category && <span>{detailsLabel(selectedCard.details.category)}</span>}
                  {selectedCard.details.hp !== undefined && selectedCard.details.hp !== null && <span>HP {selectedCard.details.hp}</span>}
                  {selectedCard.details.types.map((type) => <span key={type}>{detailsLabel(type)}</span>)}
                  {selectedCard.details.stage && <span>{detailsLabel(selectedCard.details.stage)}</span>}
                  {selectedCard.details.regulationMark && <span>規則標記 {selectedCard.details.regulationMark}</span>}
                </div>
                {selectedCard.details.abilities.length > 0 && <div className="details-section"><strong>特性</strong>{selectedCard.details.abilities.map((ability, index) => <p key={`${ability.name}-${index}`}><b>{ability.name}</b>{ability.effect && `｜${ability.effect}`}</p>)}</div>}
                {selectedCard.details.attacks.length > 0 && <div className="details-section"><strong>招式</strong>{selectedCard.details.attacks.map((attack, index) => <p key={`${attack.name}-${index}`}><b>{attack.name} {attack.damage ? `· ${attack.damage}` : ""}</b>{attack.cost.length > 0 && <small>{attack.cost.join("、")}</small>}{attack.effect && <span>{attack.effect}</span>}</p>)}</div>}
                {(selectedCard.details.weaknesses.length > 0 || selectedCard.details.resistances.length > 0 || (selectedCard.details.retreat !== null && selectedCard.details.retreat !== undefined)) && <div className="details-section details-matchups">{selectedCard.details.weaknesses.map((item, index) => <span key={`w-${index}`}>弱點：{detailsLabel(item.type)} {item.value}</span>)}{selectedCard.details.resistances.map((item, index) => <span key={`r-${index}`}>抗性：{detailsLabel(item.type)} {item.value}</span>)}{selectedCard.details.retreat !== null && selectedCard.details.retreat !== undefined && <span>撤退：{selectedCard.details.retreat}</span>}</div>}
                {Object.entries(selectedCard.details.variants).some(([, present]) => present) && <div className="details-tags">{Object.entries(selectedCard.details.variants).filter(([, present]) => present).map(([variant]) => <span key={variant}>{variantLabel(variant)}</span>)}</div>}
                {selectedCard.details.legal && <div className="details-section"><strong>賽事規則</strong><span>標準賽：{selectedCard.details.legal.standard ? "合法" : "不合法"} · 擴充賽：{selectedCard.details.legal.expanded ? "合法" : "不合法"}</span></div>}
                {selectedCard.details.illustrator && <small className="details-illustrator">插畫：{selectedCard.details.illustrator}</small>}
              </div>
            ) : <p className="details-loading">正在載入卡牌詳細資料…</p>}
            <div className="modal-buttons"><button className="button-dark" onClick={() => { updateCollection(selectedCard.id, 1); setToast(`${cardName(selectedCard)} 已加入收藏。`); setSelectedCard(null); }}><Plus size={15} /> 加入收藏</button><button className="button-secondary" onClick={() => toggleWishlist(selectedCard.id)}><Heart size={15} fill={wishlistIds.includes(selectedCard.id) ? "currentColor" : "none"} /> {wishlistIds.includes(selectedCard.id) ? "移除願望" : "加入願望"}</button><button className="button-secondary" onClick={() => { setAlertCard(selectedCard); setSelectedCard(null); }}><Bell size={15} /> 降價提醒</button></div>
            <a className="source-link" href={`https://www.tcgcollector.com/cards/jp?cardSearch=${encodeURIComponent(cardName(selectedCard))}`} target="_blank" rel="noreferrer">查看卡牌資料 <ExternalLink size={13} /></a>
          </section>
        </div>
      )}

      {alertCard && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setAlertCard(null); }}>
          <section className="alert-modal" role="dialog" aria-modal="true" aria-labelledby="alert-title">
            <button className="modal-close" aria-label="關閉" onClick={() => setAlertCard(null)}><X size={18} /></button>
            <span className="alert-modal-icon"><Bell size={20} /></span>
            <span className="section-eyebrow">價格追蹤</span>
            <h2 id="alert-title">好價格，不錯過。</h2>
            <p>當<strong>{cardName(alertCard)}</strong>的價格低於目標時，寄送電子郵件通知。</p>
            <div className="alert-card-line"><CardArt card={alertCard} className="alert-card-art" /><span><strong>{cardName(alertCard)}</strong><small>{alertCard.setId} · 目前 {money(alertCard.marketPrice, alertCard.currency, displayCurrency, false, exchangeRates)}</small></span></div>
            <form onSubmit={saveAlert}>
              <label htmlFor="alert-email">接收價格通知的電子郵件</label>
              <div className="alert-input-wrap"><input id="alert-email" type="email" autoComplete="email" maxLength={254} required value={alertEmail} placeholder="you@example.com" onChange={(event) => setAlertEmail(event.target.value)} /></div>
              <label htmlFor="alert-target">當價格低於以下金額時通知我</label>
              <div className="alert-input-wrap"><span>{displayCurrency}</span><input id="alert-target" type="number" step="0.01" min="0.01" required value={alertTarget} placeholder={String(Math.max(0.01, amountIn((alertCard.marketPrice ?? 1) * 0.9, alertCard.currency, displayCurrency, exchangeRates)).toFixed(2))} onChange={(event) => setAlertTarget(event.target.value)} /></div>
              <button className="button-dark alert-submit" type="submit"><Bell size={15} /> 建立價格提醒</button>
              <p className="alert-privacy"><ShieldCheck size={13} /> 你的電子郵件僅用於此價格提醒。</p>
            </form>
          </section>
        </div>
      )}
      {toast && <div className="toast-message"><Check size={15} />{toast}<button aria-label="關閉通知" onClick={() => setToast("")}><X size={15} /></button></div>}
    </div>
  );
}
