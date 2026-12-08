import email.header
import html
import random
import re
import secrets
import string
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import httpx

EMAIL_REGEX = re.compile(r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$")
OTP_REGEX = re.compile(
    r"(?:code|otp|pin|verification|token|passcode)\s*(?:is|:|#|-)?\s*\b(\d{3}\s\d{3}|\d{4,8})\b|\b(\d{3}\s\d{3}|\d{4,8})\b",
    re.IGNORECASE,
)

EMAIL_OPTIONS_META = [
    {
        "key": "mailtm",
        "label": "Mail.tm Live",
        "description": "Private JWT-backed temporary mailbox via Mail.tm.",
        "example": "arc9x2m1p@euploading.com",
        "category": "custom_domain",
    },
    {
        "key": "sharklasers",
        "label": "SharkLasers",
        "description": "Real disposable @sharklasers.com mailbox (GuerrillaMail).",
        "example": "arc84k2p@sharklasers.com",
        "category": "guerrilla",
    },
    {
        "key": "guerrilla",
        "label": "GuerrillaMail",
        "description": "Real disposable @guerrillamailblock.com / @guerrillamail.com.",
        "example": "arc71m9q@guerrillamailblock.com",
        "category": "guerrilla",
    },
    {
        "key": "grr_la",
        "label": "Grr.la / Pokemail",
        "description": "Real alternate relay domains (@grr.la, @pokemail.net, @spam4.me).",
        "example": "arc55z1w@grr.la",
        "category": "guerrilla",
    },
]

LEGACY_KEY_MAP = {
    "custom_domain": "mailtm",
    "dot_alias": "sharklasers",
    "plus_alias": "guerrilla",
    "alt_domain": "grr_la",
}

GUERRILLA_DOMAINS = {
    "sharklasers": ["sharklasers.com"],
    "guerrilla": ["guerrillamailblock.com", "guerrillamail.com", "guerrillamail.net"],
    "grr_la": ["grr.la", "pokemail.net", "spam4.me"],
}

GUERRILLA_API = "https://api.guerrillamail.com/ajax.php"
MAILTM_API = "https://api.mail.tm"


def extract_otp(text: str) -> Optional[str]:
    if not text:
        return None
    for match in OTP_REGEX.finditer(text):
        candidate = (match.group(1) or match.group(2) or "").replace(" ", "")
        if candidate and candidate.isdigit():
            return candidate
    return None


def _decode_subject(raw: Optional[str]) -> str:
    if not raw or not str(raw).strip():
        return "(No Subject)"
    text = str(raw).strip()
    if "=?" in text:
        try:
            parts = email.header.decode_header(text)
            decoded = []
            for chunk, enc in parts:
                if isinstance(chunk, bytes):
                    decoded.append(chunk.decode(enc or "utf-8", errors="replace"))
                else:
                    decoded.append(chunk)
            joined = "".join(decoded).strip()
            if joined:
                return html.unescape(joined)
        except Exception:
            pass
    return html.unescape(text)


def sanitize_html(raw_html: str) -> str:
    if not raw_html:
        return ""
    cleaned = re.sub(r"(?is)<(script|style|iframe|object|embed|form)[^>]*>.*?</\1>", "", raw_html)
    cleaned = re.sub(r"(?is)<(script|iframe|object|embed|meta|link)[^>]*?/?>", "", cleaned)
    cleaned = re.sub(r"(?i)\son[a-z]+\s*=\s*(['\"]).*?\1", "", cleaned)
    cleaned = re.sub(r"(?i)\son[a-z]+\s*=\s*[^\s>]+", "", cleaned)
    cleaned = re.sub(r"(?i)javascript\s*:", "blocked:", cleaned)
    return cleaned.strip()


def _strip_html(raw_html: str) -> str:
    if not raw_html:
        return ""
    text = re.sub(r"(?is)<(script|style)[^>]*>.*?</\1>", "", raw_html)
    text = re.sub(r"(?i)<br\s*/?>", "\n", text)
    text = re.sub(r"(?i)</(p|div|li|tr|h[1-6])>", "\n", text)
    text = re.sub(r"<[^>]+>", "", text)
    return html.unescape(re.sub(r"\n{3,}", "\n\n", text)).strip()


def _random_handle(length: int = 8) -> str:
    alphabet = string.ascii_lowercase + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(length))


class EmailService:
    def __init__(self) -> None:
        self._mailboxes: Dict[str, Dict[str, Any]] = {}
        self._cached_domains: Tuple[float, List[str]] = (0.0, [])

    def validate_email(self, email: str) -> bool:
        return bool(email and len(email) <= 254 and EMAIL_REGEX.match(email))

    def get_options_metadata(self) -> List[Dict[str, str]]:
        return EMAIL_OPTIONS_META

    def _resolve_modes(
        self,
        custom_domain: Optional[bool],
        options: Optional[List[str]],
    ) -> List[str]:
        valid_keys = {item["key"] for item in EMAIL_OPTIONS_META}
        if options:
            mapped = [LEGACY_KEY_MAP.get(opt, opt) for opt in options]
            filtered = [opt for opt in mapped if opt in valid_keys]
            if filtered:
                return filtered
        if custom_domain is True:
            return ["mailtm"]
        if custom_domain is False:
            return ["sharklasers", "guerrilla", "grr_la"]
        return [item["key"] for item in EMAIL_OPTIONS_META]

    async def _fetch_mailtm_domains(self) -> List[str]:
        now = time.time()
        ts, cached = self._cached_domains
        if cached and now - ts < 300:
            return cached
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(f"{MAILTM_API}/domains", headers={"User-Agent": "ArcMail/1.0"})
                if resp.status_code == 200:
                    domains = [
                        d["domain"]
                        for d in resp.json().get("hydra:member", [])
                        if d.get("isActive", True) and d.get("domain")
                    ]
                    if domains:
                        self._cached_domains = (now, domains)
                        return domains
        except Exception:
            pass
        return []

    async def _provision_mailtm(self) -> Optional[Dict[str, Any]]:
        domains = await self._fetch_mailtm_domains()
        if not domains:
            return None
        domain = random.choice(domains)
        address = f"arc{_random_handle(7)}@{domain}"
        password = secrets.token_urlsafe(14)
        try:
            async with httpx.AsyncClient(timeout=6.0) as client:
                acc_resp = await client.post(
                    f"{MAILTM_API}/accounts",
                    json={"address": address, "password": password},
                    headers={"User-Agent": "ArcMail/1.0"},
                )
                if acc_resp.status_code not in (200, 201):
                    return None
                acc_data = acc_resp.json()
                tok_resp = await client.post(
                    f"{MAILTM_API}/token",
                    json={"address": address, "password": password},
                    headers={"User-Agent": "ArcMail/1.0"},
                )
                if tok_resp.status_code != 200:
                    return None
                token = tok_resp.json().get("token")
                if not token:
                    return None
                return {
                    "email": address,
                    "provider": "mail.tm",
                    "mode": "mailtm",
                    "token": token,
                    "sid_token": None,
                    "account_id": acc_data.get("id"),
                    "created_at": time.time(),
                    "local_messages": [],
                }
        except Exception:
            return None

    async def _provision_guerrilla(self, mode: str) -> Optional[Dict[str, Any]]:
        domain = random.choice(GUERRILLA_DOMAINS.get(mode, ["sharklasers.com"]))
        user_part = f"arc{_random_handle(7)}"
        try:
            async with httpx.AsyncClient(timeout=6.5) as client:
                resp = await client.get(
                    GUERRILLA_API,
                    params={"f": "get_email_address", "lang": "en"},
                    headers={"User-Agent": "ArcMail/1.0"},
                )
                if resp.status_code != 200:
                    return None
                data = resp.json()
                sid = data.get("sid_token")
                if not sid:
                    return None
                set_resp = await client.get(
                    GUERRILLA_API,
                    params={"f": "set_email_user", "email_user": user_part, "sid_token": sid, "lang": "en"},
                    headers={"User-Agent": "ArcMail/1.0"},
                )
                if set_resp.status_code == 200:
                    sdata = set_resp.json()
                    sid = sdata.get("sid_token") or sid
                    actual_user = (sdata.get("email_addr") or f"{user_part}@{domain}").split("@")[0]
                    address = f"{actual_user}@{domain}"
                else:
                    address = data.get("email_addr") or f"{user_part}@{domain}"
                return {
                    "email": address,
                    "provider": "guerrillamail",
                    "mode": mode,
                    "token": None,
                    "sid_token": sid,
                    "created_at": time.time(),
                    "local_messages": [],
                }
        except Exception:
            return None

    async def generate_email(
        self,
        custom_domain: Optional[bool] = None,
        options: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        modes = self._resolve_modes(custom_domain, options)
        chosen_mode = random.choice(modes)

        if chosen_mode == "mailtm":
            box = await self._provision_mailtm() or await self._provision_guerrilla("sharklasers")
        else:
            box = await self._provision_guerrilla(chosen_mode) or await self._provision_mailtm()

        if box:
            self._mailboxes[box["email"].lower()] = box
            return {
                "email": box["email"],
                "mode": box["mode"],
                "provider": box["provider"],
            }

        fallback_addr = f"arc{_random_handle(7)}@arcbox.dev"
        self._ensure_local_mailbox(fallback_addr, mode="offline", provider="arcmail-local")
        return {"email": fallback_addr, "mode": "offline", "provider": "arcmail-local"}

    def _ensure_local_mailbox(
        self,
        email: str,
        mode: str = "custom",
        provider: str = "arcmail-local",
    ) -> Dict[str, Any]:
        key = email.lower()
        if key not in self._mailboxes:
            self._mailboxes[key] = {
                "email": email,
                "provider": provider,
                "mode": mode,
                "token": None,
                "sid_token": None,
                "created_at": time.time(),
                "local_messages": [],
            }
        return self._mailboxes[key]

    async def _fetch_mailtm_messages(self, token: str, recipient: str) -> List[Dict[str, Any]]:
        try:
            async with httpx.AsyncClient(timeout=5.5) as client:
                resp = await client.get(
                    f"{MAILTM_API}/messages",
                    headers={"Authorization": f"Bearer {token}", "User-Agent": "ArcMail/1.0"},
                )
                if resp.status_code != 200:
                    return []
                items = resp.json().get("hydra:member", [])
                normalized: List[Dict[str, Any]] = []
                for item in items:
                    sender_obj = item.get("from") or {}
                    sender_addr = sender_obj.get("address", "unknown@sender")
                    sender_name = sender_obj.get("name") or sender_addr.split("@")[0]
                    subject = _decode_subject(item.get("subject"))
                    intro = item.get("intro") or ""
                    otp = extract_otp(f"{subject} {intro}")
                    normalized.append(
                        {
                            "id": f"mtm_{item.get('id')}",
                            "sender": sender_addr,
                            "sender_name": sender_name,
                            "subject": subject,
                            "preview": intro[:140] or "Click to read full email.",
                            "received_at": item.get("createdAt") or datetime.now(timezone.utc).isoformat(),
                            "otp_code": otp,
                            "is_read": bool(item.get("seen", False)),
                            "source": "mail.tm",
                            "to": recipient,
                        }
                    )
                return normalized
        except Exception:
            return []

    async def _fetch_guerrilla_messages(self, sid_token: str, recipient: str) -> List[Dict[str, Any]]:
        try:
            async with httpx.AsyncClient(timeout=6.0) as client:
                resp = await client.get(
                    GUERRILLA_API,
                    params={"f": "get_email_list", "offset": 0, "sid_token": sid_token},
                    headers={"User-Agent": "ArcMail/1.0"},
                )
                if resp.status_code != 200:
                    return []
                items = resp.json().get("list", [])
                normalized: List[Dict[str, Any]] = []
                for item in items:
                    sender_addr = item.get("mail_from") or "unknown@sender"
                    sender_name = sender_addr.split("@")[0]
                    subject = _decode_subject(item.get("mail_subject") or item.get("subject"))
                    excerpt = html.unescape(item.get("mail_excerpt") or "")
                    ts = item.get("mail_timestamp")
                    try:
                        iso_dt = datetime.fromtimestamp(int(ts), tz=timezone.utc).isoformat()
                    except Exception:
                        iso_dt = datetime.now(timezone.utc).isoformat()
                    otp = extract_otp(f"{subject} {excerpt}")
                    normalized.append(
                        {
                            "id": f"gm_{item.get('mail_id')}",
                            "sender": sender_addr,
                            "sender_name": sender_name,
                            "subject": subject,
                            "preview": excerpt[:140] or "Click to read full email.",
                            "received_at": iso_dt,
                            "otp_code": otp,
                            "is_read": str(item.get("mail_read")) == "1",
                            "source": "guerrillamail",
                            "to": recipient,
                        }
                    )
                return normalized
        except Exception:
            return []

    async def list_messages(self, email: str) -> List[Dict[str, Any]]:
        box = self._ensure_local_mailbox(email)
        messages: List[Dict[str, Any]] = list(box.get("local_messages", []))
        if box.get("token"):
            messages = (await self._fetch_mailtm_messages(box["token"], box["email"])) + messages
        elif box.get("sid_token"):
            messages = (await self._fetch_guerrilla_messages(box["sid_token"], box["email"])) + messages

        messages.sort(key=lambda m: m.get("received_at", ""), reverse=True)
        return [
            {
                "id": m["id"],
                "sender": m["sender"],
                "sender_name": m["sender_name"],
                "subject": m["subject"],
                "preview": m["preview"],
                "received_at": m["received_at"],
                "otp_code": m.get("otp_code"),
                "is_read": m.get("is_read", False),
                "source": m.get("source", "relay"),
            }
            for m in messages
        ]

    async def get_message_detail(self, email: str, message_id: str) -> Optional[Dict[str, Any]]:
        box = self._ensure_local_mailbox(email)
        for msg in box.get("local_messages", []):
            if msg["id"] == message_id:
                msg["is_read"] = True
                return msg

        if box.get("token") and message_id.startswith("mtm_"):
            raw_id = message_id[4:]
            try:
                async with httpx.AsyncClient(timeout=6.0) as client:
                    resp = await client.get(
                        f"{MAILTM_API}/messages/{raw_id}",
                        headers={"Authorization": f"Bearer {box['token']}", "User-Agent": "ArcMail/1.0"},
                    )
                    if resp.status_code != 200:
                        return None
                    data = resp.json()
                    sender_obj = data.get("from") or {}
                    sender_addr = sender_obj.get("address", "unknown@sender")
                    sender_name = sender_obj.get("name") or sender_addr.split("@")[0]
                    subject = _decode_subject(data.get("subject"))
                    text_body = data.get("text") or ""
                    html_parts = data.get("html") or []
                    raw_html = "\n".join(html_parts) if isinstance(html_parts, list) else str(html_parts)
                    clean_html = sanitize_html(raw_html) or f"<pre>{html.escape(text_body)}</pre>"
                    otp = extract_otp(f"{subject}\n{text_body or _strip_html(clean_html)}")
                    return {
                        "id": message_id,
                        "sender": sender_addr,
                        "sender_name": sender_name,
                        "subject": subject,
                        "preview": (text_body or subject)[:140],
                        "received_at": data.get("createdAt") or datetime.now(timezone.utc).isoformat(),
                        "otp_code": otp,
                        "is_read": True,
                        "source": "mail.tm",
                        "to": box["email"],
                        "text_body": text_body or _strip_html(clean_html),
                        "html_body": clean_html,
                    }
            except Exception:
                return None

        if box.get("sid_token") and message_id.startswith("gm_"):
            raw_id = message_id[3:]
            try:
                async with httpx.AsyncClient(timeout=6.0) as client:
                    resp = await client.get(
                        GUERRILLA_API,
                        params={"f": "fetch_email", "email_id": raw_id, "sid_token": box["sid_token"]},
                        headers={"User-Agent": "ArcMail/1.0"},
                    )
                    if resp.status_code != 200:
                        return None
                    data = resp.json()
                    sender_addr = data.get("mail_from") or "unknown@sender"
                    sender_name = sender_addr.split("@")[0]
                    subject = _decode_subject(data.get("mail_subject") or data.get("subject"))
                    raw_html = data.get("mail_body") or ""
                    clean_html = sanitize_html(raw_html)
                    text_body = _strip_html(raw_html)
                    try:
                        iso_dt = datetime.fromtimestamp(int(data.get("mail_timestamp", 0)), tz=timezone.utc).isoformat()
                    except Exception:
                        iso_dt = datetime.now(timezone.utc).isoformat()
                    otp = extract_otp(f"{subject}\n{text_body}")
                    return {
                        "id": message_id,
                        "sender": sender_addr,
                        "sender_name": sender_name,
                        "subject": subject,
                        "preview": text_body[:140] or subject,
                        "received_at": iso_dt,
                        "otp_code": otp,
                        "is_read": True,
                        "source": "guerrillamail",
                        "to": box["email"],
                        "text_body": text_body or "(HTML-only email)",
                        "html_body": clean_html or f"<pre>{html.escape(text_body)}</pre>",
                    }
            except Exception:
                return None

        return None

    def simulate_incoming_email(
        self,
        email: str,
        sender: str = "security@arc-verify.io",
        subject: str = "Your verification code",
        body_text: Optional[str] = None,
        otp: Optional[str] = None,
    ) -> Dict[str, Any]:
        box = self._ensure_local_mailbox(email)
        code = otp or f"{secrets.randbelow(900000) + 100000}"
        final_subject = f"{subject} ({code})" if code not in subject else subject
        text_content = body_text or (
            f"Verification Code: {code}\n\n"
            f"Use this code to verify {email}. Expires in 10 minutes."
        )
        safe_code = html.escape(code)
        safe_email = html.escape(email)
        html_content = (
            '<div style="font-family:Inter,system-ui,sans-serif;background:#0c0c0e;color:#e4e4e7;padding:24px;border-radius:12px;">'
            '<p style="margin:0 0 8px;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#38bdf8;">ArcVerify Security</p>'
            '<h2 style="margin:0 0 12px;font-size:18px;color:#ffffff;">Verification Code</h2>'
            f'<p style="margin:0 0 16px;font-size:13px;color:#a1a1aa;">Code for <strong style="color:#ffffff;">{safe_email}</strong>:</p>'
            f'<div style="display:inline-block;padding:10px 18px;background:#18181b;border:1px solid #0099ff;border-radius:10px;font-family:monospace;font-size:24px;font-weight:700;letter-spacing:0.18em;color:#ffffff;">{safe_code}</div>'
            "</div>"
        )
        record = {
            "id": f"sim_{secrets.token_hex(6)}",
            "sender": sender,
            "sender_name": sender.split("@")[0].replace(".", " ").title(),
            "subject": final_subject,
            "preview": f"Verification Code: {code}",
            "received_at": datetime.now(timezone.utc).isoformat(),
            "otp_code": extract_otp(f"{final_subject} {text_content}") or code,
            "is_read": False,
            "source": "sandbox",
            "to": email,
            "text_body": text_content,
            "html_body": html_content,
        }
        box["local_messages"].insert(0, record)
        return record
