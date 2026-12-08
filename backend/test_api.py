import asyncio
import httpx

from backend.main import app


async def run_all_tests():
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/v1/health")
        assert res.status_code == 200
        assert res.json()["status"] == "operational"

        opts = await client.get("/api/v1/email/options")
        assert opts.status_code == 200
        assert len(opts.json()["options"]) == 4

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
