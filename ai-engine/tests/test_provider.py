"""Offline provider checks: no network, credentials or model server required."""
import unittest
from unittest.mock import patch
import httpx
from app.config import Settings
from app.models.openai_compatible import OpenAICompatibleProvider


class AdapterTests(unittest.IsolatedAsyncioTestCase):
    def provider(self):
        s = Settings(_env_file=None, model_default_base_url="http://default.test/v1",
                     model_default_api_key="default-test", model_text_base_url="http://text.test/v1",
                     model_text_api_key="", model_code_base_url="http://code.test/v1",
                     model_code_api_key="code-test", model_vision_base_url="", model_vision_api_key="")
        with patch("app.models.openai_compatible.get_settings", return_value=s):
            return OpenAICompatibleProvider()

    async def test_credential_scope(self):
        provider = self.provider()
        for role, host, expected in [
            ("TEXT", "text.test", None), ("CODE", "code.test", "Bearer code-test"),
            ("OCR", "default.test", "Bearer default-test"), (None, "default.test", "Bearer default-test"),
        ]:
            client = await provider._http(role)
            self.addAsyncCleanup(client.aclose)
            self.assertEqual(client.base_url.host, host)
            self.assertEqual(client.headers.get("Authorization"), expected)

    async def test_chat_and_embedding_contracts(self):
        provider = self.provider()

        def handler(request):
            if request.url.path == "/v1/chat/completions":
                return httpx.Response(200, json={"choices": [{"message": {"content": "<think>internal</think> Final answer"}}]})
            self.assertEqual(request.url.path, "/v1/embeddings")
            return httpx.Response(200, json={"data": [{"index": 1, "embedding": [2]}, {"index": 0, "embedding": [1]}]})

        async with httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://offline.test/v1") as client:
            provider._clients[None] = client
            self.assertEqual((await provider.chat(model_id="test", messages=[]))["content"], "Final answer")
            self.assertEqual(await provider.embed(inputs=["one", "two"]), [[1], [2]])
