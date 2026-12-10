#!/usr/bin/env node
import { CardexClient } from "./index.js";
import { supportedCurrencies, type CollectionItem, type Currency } from "@cardex/shared";

function isCurrency(value: string): value is Currency {
  return supportedCurrencies.some((currency) => currency === value);
}

async function main(): Promise<void> {
  const [, , command, ...args] = process.argv;
  const client = new CardexClient({
    baseUrl: process.env.CARDEX_API_URL ?? "http://localhost:8787"
  });

  if (command === "cards") {
    const result = await client.listCards({ q: args.join(" "), limit: 25 });
    console.table(result.cards.map(({ id, name, nameZh, setName, setNameZh, marketPrice, currency }) => ({
      卡牌編號: id,
      卡牌名稱: nameZh || name,
      系列: setNameZh || setName,
      價格: marketPrice === null ? "—" : `${marketPrice.toFixed(2)} ${currency}`
    })));
    console.log(`共 ${result.total} 張卡牌符合搜尋條件。`);
    return;
  }

  if (command === "card") {
    const id = args[0];
    if (!id) throw new Error("用法：cardex card <卡牌編號>");
    console.log(JSON.stringify(await client.getCard(id), null, 2));
    return;
  }

  if (command === "value") {
    let currency: Currency = "EUR";
    const currencyOption = args.indexOf("--currency");
    if (currencyOption !== -1) {
      const requestedCurrency = args[currencyOption + 1];
      if (!requestedCurrency || !isCurrency(requestedCurrency)) {
        throw new Error(`幣別必須是：${supportedCurrencies.join(", ")}。`);
      }
      currency = requestedCurrency;
      args.splice(currencyOption, 2);
    }
    if (args.length === 0) throw new Error("用法：cardex value <卡牌編號:數量> [...]");
    const collection: CollectionItem[] = args.map((entry) => {
      const [cardId, rawQuantity, extra] = entry.split(":");
      const quantity = Number(rawQuantity ?? "1");
      if (!cardId || extra !== undefined || !Number.isInteger(quantity) || quantity <= 0) {
        throw new Error(`收藏項目「${entry}」格式錯誤，請使用 卡牌編號:數量。`);
      }
      return { cardId, quantity };
    });
    const value = await client.valueCollection({ items: collection, currency });
    console.log(JSON.stringify(value, null, 2));
    return;
  }

  console.log([
    "Cardex 命令列工具",
    "",
    "  cardex cards [搜尋文字]",
    "  cardex card <卡牌編號>",
    "  cardex value <卡牌編號:數量> [...] [--currency EUR|USD|JPY|TWD]",
    "",
    "設定 CARDEX_API_URL 可指定 API 網址。"
  ].join("\n"));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
