import unittest
from unittest.mock import patch

from cardex_sdk.client import CardexApiError, CardexClient


class CardexClientTests(unittest.TestCase):
    def test_collection_validation_happens_before_network_request(self) -> None:
        client = CardexClient("https://cards.example")
        with patch.object(client, "_request") as request:
            with self.assertRaises(ValueError):
                client.value_collection([{"cardId": "SV2a-151", "quantity": 0}])
            request.assert_not_called()

    def test_api_error_is_reported(self) -> None:
        client = CardexClient("https://cards.example")
        with patch.object(client, "_request", side_effect=CardexApiError(404, "missing")):
            with self.assertRaisesRegex(CardexApiError, "404"):
                client.get_card("SV2a-151")


if __name__ == "__main__":
    unittest.main()
