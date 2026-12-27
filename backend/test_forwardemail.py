import os
import unittest
from unittest.mock import patch

import httpx

from backend.main import app, email_service
from backend.storage import MailboxStore


class ForwardEmailTest(unittest.IsolatedAsyncioTestCase):
    @patch.dict(os.environ, VERCEL="1")
    async def test_delivery(self):
        store = MailboxStore(db_path=":memory:", database_url="")
        self.addCleanup(store.close)
        recipient = "tester@mail.vaishnav.fun"
        url = "/api/v1/email/forwardemail"
        payload = {
            "recipients": [recipient, recipient, "other@example.org"],
            "from": {"text": "Test <sender@example.org>"},
            "to": {"text": "unrelated@mail.vaishnav.fun"},
            "subject": "Test", "text": "Delivery test", "html": False,
        }
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            with patch.object(email_service, "store", store), patch("backend.main._forwardemail_source") as verify:
                client.headers["x-vercel-forwarded-for"] = "192.0.2.1"
                verify.return_value = False
                assert (await client.post(url, json=payload)).status_code == 401
                verify.return_value = True
                result = await client.post(url, json=payload)
                assert result.status_code == 200 and result.json()["delivered"] == 1
                assert store.list_messages(recipient)[0]["preview"] == "Delivery test"
                assert not store.list_messages("unrelated@mail.vaishnav.fun")
                payload.pop("recipients")
                payload["session"] = {"recipient": recipient}
                assert (await client.post(url, json=payload)).status_code == 200
                assert len(store.list_messages(recipient)) == 2
