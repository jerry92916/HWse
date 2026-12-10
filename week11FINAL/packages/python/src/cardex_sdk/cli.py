from __future__ import annotations

import argparse
import json
import sys

from .client import CardexClient, CollectionItem


def main() -> None:
    parser = argparse.ArgumentParser(prog="cardex")
    commands = parser.add_subparsers(dest="command", required=True)

    cards = commands.add_parser("cards", help="搜尋卡牌")
    cards.add_argument("query", nargs="?", default="")

    card = commands.add_parser("card", help="查看單張卡牌")
    card.add_argument("card_id")

    value = commands.add_parser("value", help="估算收藏清單")
    value.add_argument("items", nargs="+", help="卡牌編號或 卡牌編號:數量")
    value.add_argument("--currency", choices=["EUR", "USD", "JPY", "TWD"], default="EUR")

    args = parser.parse_args()
    client = CardexClient()
    try:
        if args.command == "cards":
            result = client.list_cards(query=args.query or None, limit=25)
            for entry in result["cards"]:
                print(
                    f"{entry.get('id', '')}\t{entry.get('nameZh') or entry.get('name', '')}"
                    f"\t{entry.get('marketPrice') if entry.get('marketPrice') is not None else '—'}"
                    f" {entry.get('currency', '')}"
                )
            print(f"共 {result['total']} 張卡牌符合搜尋條件。")
            return
        if args.command == "card":
            print(json.dumps(client.get_card(args.card_id), ensure_ascii=False, indent=2))
            return

        collection: list[CollectionItem] = []
        for entry in args.items:
            card_id, separator, raw_quantity = entry.partition(":")
            if not card_id:
                parser.error(f"收藏項目格式錯誤：{entry}")
            try:
                quantity = int(raw_quantity) if separator else 1
            except ValueError:
                parser.error(f"收藏數量不是整數：{entry}")
            collection.append({"cardId": card_id, "quantity": quantity})
        result = client.value_collection(collection, args.currency)
        print(json.dumps(result, ensure_ascii=False, indent=2))
    except (ValueError, ConnectionError, RuntimeError) as error:
        print(str(error), file=sys.stderr)
        raise SystemExit(1) from error


if __name__ == "__main__":
    main()
