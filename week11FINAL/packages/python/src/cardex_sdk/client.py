from __future__ import annotations

import json
import os
from collections.abc import Sequence
from typing import Literal, TypedDict, cast
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


Currency = Literal["EUR", "USD", "JPY", "TWD"]


class CollectionItem(TypedDict):
    cardId: str
    quantity: int


class Valuation(TypedDict):
    total: float
    previousTotal: float
    change: float
    changePercent: float
    pricedItems: int
    totalItems: int
    currency: Currency


class CardList(TypedDict):
    cards: list[dict[str, object]]
    total: int


class CardexApiError(RuntimeError):
    def __init__(self, status: int, message: str) -> None:
        super().__init__(f"Cardex API 錯誤 {status}：{message}")
        self.status = status


class CardexClient:
    def __init__(self, base_url: str | None = None, timeout: float = 15) -> None:
        self.base_url = (base_url or os.environ.get(
            "CARDEX_API_URL", "http://localhost:8787"
        )).rstrip("/")
        self.timeout = timeout

    def list_cards(
        self,
        query: str | None = None,
        set_id: str | None = None,
        limit: int = 80,
        offset: int = 0,
    ) -> CardList:
        if not 1 <= limit <= 100 or not 0 <= offset <= 1_000_000:
            raise ValueError("limit 必須介於 1 到 100，offset 必須介於 0 到 1000000。")
        params = [f"limit={limit}", f"offset={offset}"]
        if query:
            from urllib.parse import quote

            params.append(f"q={quote(query, safe='')}")
        if set_id:
            from urllib.parse import quote

            params.append(f"set={quote(set_id, safe='')}")
        result = self._request(f"/api/cards?{'&'.join(params)}")
        if (
            not isinstance(result, dict)
            or not isinstance(result.get("cards"), list)
            or not isinstance(result.get("total"), int)
            or not all(isinstance(card, dict) for card in result["cards"])
        ):
            raise ValueError("API 回傳的卡牌清單格式無效。")
        return cast(CardList, result)

    def get_card(self, card_id: str) -> dict[str, object]:
        if not card_id:
            raise ValueError("card_id 不可為空。")
        from urllib.parse import quote

        result = self._request(f"/api/cards/{quote(card_id, safe='')}")
        if not isinstance(result, dict):
            raise ValueError("API 回傳的卡牌資料格式無效。")
        return result

    def value_collection(
        self,
        items: Sequence[CollectionItem],
        currency: Currency = "EUR",
    ) -> Valuation:
        if not items or len(items) > 100:
            raise ValueError("收藏清單必須包含 1 到 100 個項目。")
        if currency not in {"EUR", "USD", "JPY", "TWD"}:
            raise ValueError("不支援的估價幣別。")
        for item in items:
            if not item["cardId"] or not 1 <= item["quantity"] <= 999:
                raise ValueError("收藏項目必須有卡牌編號，數量需介於 1 到 999。")
        result = self._request(
            "/api/valuation",
            method="POST",
            payload={"items": list(items), "currency": currency},
        )
        required_numbers = (
            "total",
            "previousTotal",
            "change",
            "changePercent",
            "pricedItems",
            "totalItems",
        )
        if (
            not isinstance(result, dict)
            or not all(isinstance(result.get(key), (int, float)) for key in required_numbers)
            or result.get("currency") not in {"EUR", "USD", "JPY", "TWD"}
        ):
            raise ValueError("API 回傳的估價資料格式無效。")
        return cast(Valuation, result)

    def _request(
        self,
        path: str,
        method: str = "GET",
        payload: dict[str, object] | None = None,
    ) -> object:
        data = json.dumps(payload).encode() if payload is not None else None
        headers = {"accept": "application/json"}
        if data is not None:
            headers["content-type"] = "application/json"
        request = Request(f"{self.base_url}{path}", data=data, headers=headers, method=method)
        try:
            with urlopen(request, timeout=self.timeout) as response:
                return json.loads(response.read())
        except HTTPError as error:
            message = error.read().decode("utf-8", errors="replace")
            raise CardexApiError(error.code, message or error.reason) from error
        except URLError as error:
            raise ConnectionError(f"無法連線至 Cardex API：{error.reason}") from error
