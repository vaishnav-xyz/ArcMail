import html
import random
import re
import secrets
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import httpx

from backend.services.email_service import extract_otp

PHONE_REGEX = re.compile(r"^\+?[1-9]\d{6,15}$")

COUNTRIES: Dict[str, Dict[str, Any]] = {
    "GB": {
        "code": "GB",
        "name": "United Kingdom",
        "dial_code": "+44",
        "slug": "united-kingdom",
        "carrier": "AnonymSMS UK",
    },
    "FI": {
        "code": "FI",
        "name": "Finland",
        "dial_code": "+358",
        "slug": "finland",
        "carrier": "AnonymSMS FI",
    },
    "NL": {
        "code": "NL",
        "name": "Netherlands",
        "dial_code": "+31",
        "slug": "netherlands",
        "carrier": "AnonymSMS NL",
    },
}

ANONYMSMS_BASE = "https://anonymsms.com"
BROWSER_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
}

CARD_REGEX = re.compile(
    r'<div class="flex items-center justify-between text-xs text-zinc-500">.*?'
    r'<(?:a|span)[^>]*>(.*?)</(?:a|span)>\s*'
    r'<time[^>]*dateTime="([^"]+)"[^>]*>.*?</time></div>\s*'
    r'<p[^>]*>(.*?)</p>',
    re.S,
)


class SmsService:
    def __init__(self) -> None:
        self._numbers: Dict[str, Dict[str, Any]] = {}
        self._pool_cache: Dict[str, Tuple[float, List[str]]] = {}

    def list_countries(self) -> List[Dict[str, str]]:
        return [
            {
                "code": c["code"],
                "name": c["name"],
                "dial_code": c["dial_code"],
                "carrier": c["carrier"],
            }
            for c in COUNTRIES.values()
        ]

    def validate_country(self, country: Optional[str]) -> bool:
        if country is None or country == "" or country.upper() == "ALL":
            return True
        return country.upper() in COUNTRIES

    def normalize_number(self, number: str) -> str:
        cleaned = re.sub(r"[\s\-()]", "", number or "")
        if cleaned and not cleaned.startswith("+"):
            cleaned = f"+{cleaned}"
        return cleaned

    def validate_number(self, number: str) -> bool:
        normalized = self.normalize_number(number)
        return bool(PHONE_REGEX.match(normalized))

    async def _is_number_active(self, client: httpx.AsyncClient, digits: str) -> bool:
        try:
            resp = await client.get(f"{ANONYMSMS_BASE}/number/{digits}")
            return resp.status_code == 200 and str(resp.url).endswith(digits) and "messages received" in resp.text
        except Exception:
            return False

    async def _fetch_live_pool(self, country_code: str) -> List[str]:
        now = time.time()
        cached = self._pool_cache.get(country_code)
        if cached and now - cached[0] < 180 and cached[1]:
            return cached[1]

        cfg = COUNTRIES[country_code]
        dial_digits = cfg["dial_code"].lstrip("+")
        try:
            async with httpx.AsyncClient(timeout=7.5, follow_redirects=True, headers=BROWSER_HEADERS) as client:
                resp = await client.get(f"{ANONYMSMS_BASE}/{cfg['slug']}")
                if resp.status_code == 200:
                    raw_nums = [
                        n
                        for n in dict.fromkeys(re.findall(r"/number/(\d{8,15})", resp.text))
                        if n.startswith(dial_digits)
                    ]
                    active_nums: List[str] = []
                    for n in raw_nums[:10]:
                        if await self._is_number_active(client, n):
                            active_nums.append(f"+{n}")
                            if len(active_nums) >= 8:
                                break
                    if active_nums:
                        self._pool_cache[country_code] = (now, active_nums)
                        return active_nums
        except Exception:
            pass
        return []

    async def generate_number(self, country: Optional[str] = None) -> Dict[str, Any]:
        if country and country.upper() != "ALL":
            chosen_code = country.upper()
            pool = await self._fetch_live_pool(chosen_code)
        else:
            codes = list(COUNTRIES.keys())
            random.shuffle(codes)
            chosen_code = codes[0]
            pool = []
            for code in codes:
                pool = await self._fetch_live_pool(code)
                if pool:
                    chosen_code = code
                    break

        cfg = COUNTRIES[chosen_code]
        if pool:
            number = random.choice(pool)
            carrier = f"{cfg['carrier']} (Live)"
        else:
            sub = "".join(str(secrets.randbelow(10)) for _ in range(8))
            number = f"{cfg['dial_code']}{sub}"
            carrier = "ArcGateway Fallback"

        if number not in self._numbers:
            self._numbers[number] = {
                "number": number,
                "country": cfg["code"],
                "country_name": cfg["name"],
                "dial_code": cfg["dial_code"],
                "carrier": carrier,
                "local_messages": [],
            }
        else:
            self._numbers[number]["carrier"] = carrier

        return {
            "number": number,
            "country": cfg["code"],
            "country_name": cfg["name"],
            "dial_code": cfg["dial_code"],
            "carrier": carrier,
        }

    async def _fetch_live_sms(self, normalized: str) -> List[Dict[str, Any]]:
        digits = normalized.lstrip("+")
        try:
            headers = {**BROWSER_HEADERS, "Cache-Control": "no-cache", "Pragma": "no-cache"}
            async with httpx.AsyncClient(timeout=7.5, follow_redirects=True, headers=headers) as client:
                resp = await client.get(f"{ANONYMSMS_BASE}/number/{digits}")
                if resp.status_code != 200 or not str(resp.url).endswith(digits):
                    return []
                matches = CARD_REGEX.findall(resp.text)
                results: List[Dict[str, Any]] = []
                for idx, (raw_sender, dt, raw_body) in enumerate(matches):
                    sender = html.unescape(re.sub(r"<[^>]+>", "", raw_sender)).strip() or "SMS"
                    body = html.unescape(re.sub(r"<[^>]+>", "", raw_body)).strip()
                    if not body:
                        continue
                    results.append(
                        {
                            "id": f"live_{digits}_{idx}_{hash(dt + body) & 0xffff}",
                            "sender": sender,
                            "text": body,
                            "received_at": dt,
                            "otp_code": extract_otp(body),
                            "source": "anonymsms",
                        }
                    )
                return results
        except Exception:
            return []

    async def list_messages(self, number: str) -> List[Dict[str, Any]]:
        normalized = self.normalize_number(number)
        local = list((self._numbers.get(normalized) or {}).get("local_messages", []))
        live = await self._fetch_live_sms(normalized)
        combined = local + live
        combined.sort(key=lambda m: m.get("received_at", ""), reverse=True)
        return combined

    def simulate_incoming_sms(
        self,
        number: str,
        sender: str = "ArcAuth",
        text: Optional[str] = None,
        otp: Optional[str] = None,
    ) -> Dict[str, Any]:
        normalized = self.normalize_number(number)
        if normalized not in self._numbers:
            self._numbers[normalized] = {
                "number": normalized,
                "country": "GB",
                "country_name": "United Kingdom",
                "dial_code": "+44",
                "carrier": "ArcGateway Sandbox",
                "local_messages": [],
            }
        code = otp or f"{secrets.randbelow(900000) + 100000}"
        body = text or f"[{sender}] Your verification code is {code}. Valid for 5 minutes."
        msg = {
            "id": f"sms_{secrets.token_hex(6)}",
            "sender": sender,
            "text": body,
            "received_at": datetime.now(timezone.utc).isoformat(),
            "otp_code": extract_otp(body) or code,
            "source": "sandbox",
        }
        self._numbers[normalized]["local_messages"].insert(0, msg)
        return msg
