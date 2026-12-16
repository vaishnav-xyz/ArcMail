import asyncio
import base64
import hashlib
import hmac
import json
import os
import secrets
import tempfile
import time

import httpx

import backend.main as main_mod
from backend.main import app
from backend.storage import MailboxStore


async def run_custom_domain_tests(client: httpx.AsyncClient):
    handle = f"qa_{secrets.token_hex(4)}"
    gen = await client.post(
        "/api/v1/email/generate",
        json={"username": handle, "domain": "mail.vaishnav.fun"},
    )
    assert gen.status_code == 200, gen.text
    gdata = gen.json()
    expected_email = f"{handle}@mail.vaishnav.fun"
    assert gdata["email"] == expected_email
    assert gdata["mode"] == "custom_24h"
    assert 86300 <= gdata["expires_in_seconds"] <= 86400
    assert gdata["expires_at"]

    dup = await client.post(
        "/api/v1/email/generate",
        json={"username": handle, "domain": "mail.vaishnav.fun"},
    )
    assert dup.status_code == 409, dup.text
    assert dup.json()["error"]["code"] == "EMAIL_TAKEN"

    reused = await client.post(
        "/api/v1/email/generate",
        json={"username": handle, "domain": "mail.vaishnav.fun", "reuse_if_active": True},
    )
    assert reused.status_code == 200, reused.text
    assert reused.json()["email"] == expected_email

    rand_custom = await client.post("/api/v1/email/generate", json={"options": ["custom_24h"]})
    assert rand_custom.status_code == 200
    assert rand_custom.json()["email"].count("-") >= 2
    await client.delete(f"/api/v1/email/{rand_custom.json()['email']}")

    bad_handle = await client.post(
        "/api/v1/email/generate",
        json={"username": "postmaster", "domain": "mail.vaishnav.fun"},
    )
    assert bad_handle.status_code == 400
    assert bad_handle.json()["error"]["code"] == "INVALID_HANDLE"

    prev_secret = os.environ.get("INBOUND_WEBHOOK_SECRET")
    os.environ["INBOUND_WEBHOOK_SECRET"] = "test-webhook-secret"
    try:
        unauth = await client.post(
            "/api/v1/email/inbound",
            json={
                "to": expected_email,
                "from": "sender@example.com",
                "subject": "Denied",
                "text": "Should fail",
            },
        )
        assert unauth.status_code == 401

        raw_mime = (
            "From: ArcVerify <verify@example.org>\r\n"
            f"To: {expected_email}\r\n"
            "Subject: Confirm your ArcMail login\r\n"
            "MIME-Version: 1.0\r\n"
            "Content-Type: text/plain; charset=utf-8\r\n\r\n"
            "Your login verification code is 739204.\r\n"
        )
        inbound = await client.post(
            "/api/v1/email/inbound",
            headers={"X-ArcMail-Secret": "test-webhook-secret"},
            json={
                "to": expected_email,
                "from": "verify@example.org",
                "raw": raw_mime,
            },
        )
        assert inbound.status_code == 201, inbound.text
        idata = inbound.json()
        assert idata["email"] == expected_email
        assert idata["otp_code"] == "739204"

        fe_body = json.dumps(
            {
                "envelope": {"from": "noreply@example.net", "to": [expected_email]},
                "headers": {"subject": "Webhook OTP"},
                "text": "Security code: 918273",
            }
        ).encode("utf-8")
        fe_sig = hmac.new(b"test-webhook-secret", fe_body, hashlib.sha256).hexdigest()
        fe_inbound = await client.post(
            "/api/v1/email/inbound",
            content=fe_body,
            headers={
                "Content-Type": "application/json",
                "X-Webhook-Signature": fe_sig,
            },
        )
        assert fe_inbound.status_code == 201, fe_inbound.text
        assert fe_inbound.json()["otp_code"] == "918273"

        raw_key = b"resend-svix-test-key-32-bytes!!!"
        whsec = "whsec_" + base64.b64encode(raw_key).decode("ascii")
        os.environ["RESEND_WEBHOOK_SECRET"] = whsec
        orig_fetcher = main_mod._fetch_resend_received_email

        async def fake_resend_fetch(email_id: str, api_key: str):
            return {
                "id": email_id,
                "to": [expected_email],
                "from": "auth@resend-test.io",
                "subject": "Resend OTP",
                "text": "Your Resend OTP is 654321.",
                "html": "<p>Your Resend OTP is <b>654321</b>.</p>",
                "headers": {"from": "Resend Auth <auth@resend-test.io>"},
            }

        main_mod._fetch_resend_received_email = fake_resend_fetch
        try:
            resend_payload = json.dumps(
                {
                    "type": "email.received",
                    "created_at": "2026-12-16T14:30:00Z",
                    "data": {
                        "email_id": "email_12345",
                        "to": [expected_email],
                        "from": "auth@resend-test.io",
                        "subject": "Resend OTP",
                    },
                }
            ).encode("utf-8")
            svix_id = "msg_test_1"
            svix_ts = str(int(time.time()))
            signed = f"{svix_id}.{svix_ts}.{resend_payload.decode('utf-8')}".encode("utf-8")
            svix_sig = "v1," + base64.b64encode(hmac.new(raw_key, signed, hashlib.sha256).digest()).decode("ascii")

            resend_resp = await client.post(
                "/api/v1/email/inbound",
                content=resend_payload,
                headers={
                    "Content-Type": "application/json",
                    "svix-id": svix_id,
                    "svix-timestamp": svix_ts,
                    "svix-signature": svix_sig,
                },
            )
            assert resend_resp.status_code == 201, resend_resp.text
            assert resend_resp.json()["otp_code"] == "654321"
        finally:
            main_mod._fetch_resend_received_email = orig_fetcher
            os.environ.pop("RESEND_WEBHOOK_SECRET", None)
    finally:
        if prev_secret is None:
            os.environ.pop("INBOUND_WEBHOOK_SECRET", None)
        else:
            os.environ["INBOUND_WEBHOOK_SECRET"] = prev_secret

    inbox = await client.get(f"/api/v1/email/{expected_email}/messages")
    assert inbox.status_code == 200
    inbox_data = inbox.json()
    assert inbox_data["count"] == 3
    assert inbox_data["expires_at"]
    msg_id = inbox_data["messages"][0]["id"]
    otps = {m["otp_code"] for m in inbox_data["messages"]}
    assert {"739204", "918273", "654321"}.issubset(otps)

    detail = await client.get(f"/api/v1/email/{expected_email}/messages/{msg_id}")
    assert detail.status_code == 200
    assert detail.json()["message"]["otp_code"] in {"739204", "918273", "654321"}

    clear_only = await client.delete(f"/api/v1/email/{expected_email}?messages_only=true")
    assert clear_only.status_code == 200
    assert clear_only.json()["deleted"] is False
    assert clear_only.json()["cleared_messages"] == 3

    after_clear = await client.get(f"/api/v1/email/{expected_email}/messages")
    assert after_clear.status_code == 200
    assert after_clear.json()["count"] == 0
    assert after_clear.json()["expires_at"]

    burned = await client.delete(f"/api/v1/email/{expected_email}")
    assert burned.status_code == 200
    assert burned.json()["deleted"] is True

    after_burn = await client.get(f"/api/v1/email/{expected_email}/messages")
    assert after_burn.status_code == 200
    assert after_burn.json()["count"] == 0


def run_expiry_storage_tests():
    with tempfile.TemporaryDirectory() as tmpdir:
        db_file = os.path.join(tmpdir, "test_expiry.db")
        store = MailboxStore(db_path=db_file, database_url="")
        try:
            now = time.time()
            store.create_mailbox(
                email="expiring@mail.vaishnav.fun",
                local_part="expiring",
                domain="mail.vaishnav.fun",
                ttl_seconds=86400,
                now=now - 86401,
            )
            assert store.get_mailbox("expiring@mail.vaishnav.fun", now=now) is None
            recreated = store.create_mailbox(
                email="expiring@mail.vaishnav.fun",
                local_part="expiring",
                domain="mail.vaishnav.fun",
                ttl_seconds=86400,
                now=now,
            )
            assert recreated["email"] == "expiring@mail.vaishnav.fun"
            assert store.delete_mailbox("expiring@mail.vaishnav.fun") is True
        finally:
            store.close()

        fallback_db = os.path.join(tmpdir, "fallback.db")
        bad_pg = MailboxStore(
            db_path=fallback_db,
            database_url="postgresql://user:pass@127.0.0.1:59999/nonexistent",
        )
        try:
            assert bad_pg.backend_name == "sqlite (postgres-fallback)"
            created = bad_pg.create_mailbox("fb@mail.vaishnav.fun", "fb", "mail.vaishnav.fun")
            assert created["email"] == "fb@mail.vaishnav.fun"
        finally:
            bad_pg.close()


async def run_all_tests():
    run_expiry_storage_tests()

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/v1/health")
        assert res.status_code == 200
        assert res.json()["status"] == "operational"
        assert "mail.vaishnav.fun" in res.json()["custom_domains"]

        opts = await client.get("/api/v1/email/options")
        assert opts.status_code == 200
        assert len(opts.json()["options"]) == 5
        assert "mail.vaishnav.fun" in opts.json()["custom_domains"]

        await run_custom_domain_tests(client)

        countries = await client.get("/api/v1/sms/countries")
        assert countries.status_code == 200
        assert any(c["code"] == "GB" for c in countries.json()["countries"])

        gen_gm = await client.post("/api/v1/email/generate", json={"options": ["sharklasers"]})
        assert gen_gm.status_code == 200
        gm_data = gen_gm.json()
        print("Live Guerrilla email:", gm_data)
        assert "@" in gm_data["email"]

        gm_inbox = await client.get(f"/api/v1/email/{gm_data['email']}/messages")
        assert gm_inbox.status_code == 200
        print("Guerrilla inbox count:", gm_inbox.json()["count"])

        gen_live = await client.post("/api/v1/email/generate", json={"custom_domain": True})
        assert gen_live.status_code == 200
        print("Live Mail.tm email:", gen_live.json())

        bad = await client.get("/api/v1/email/not-an-email/messages")
        assert bad.status_code == 400
        assert bad.json()["error"]["code"] == "INVALID_EMAIL"

        for c_code, prefix in [("GB", "+44"), ("FI", "+358"), ("NL", "+31")]:
            gen_sms = await client.post("/api/v1/sms/generate", json={"country": c_code})
            assert gen_sms.status_code == 200
            sms_data = gen_sms.json()
            number = sms_data["number"]
            assert number.startswith(prefix), f"Expected {prefix} for {c_code}, got {number}"
            sms_inbox = await client.get(f"/api/v1/sms/{number}/messages")
            assert sms_inbox.status_code == 200
            cnt = sms_inbox.json()["count"]
            print(f"Live SMS {c_code}: {number} -> {cnt} messages")
            assert cnt > 0, f"Expected live SMS messages for {number}"

        bad_country = await client.post("/api/v1/sms/generate", json={"country": "ZZ"})
        assert bad_country.status_code == 400
        assert bad_country.json()["error"]["code"] == "INVALID_COUNTRY"

        root = await client.get("/")
        assert root.status_code == 200
        assert "ArcMail" in root.text

    print("ALL_LIVE_BACKEND_TESTS_PASSED")


if __name__ == "__main__":
    asyncio.run(run_all_tests())
