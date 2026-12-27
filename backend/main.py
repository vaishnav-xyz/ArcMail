import asyncio
import base64
import hashlib
import hmac
import os
import secrets
import socket
import time
from collections import defaultdict, deque
from pathlib import Path
from typing import Deque, Dict, Optional

import httpx

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from backend.models import (
    EmailGenerateRequest,
    EmailForwardRequest,
    EmailGenerateResponse,
    EmailInboundRequest,
    EmailMessageDetailResponse,
    EmailMessagesResponse,
    EmailSimulateRequest,
    SmsGenerateRequest,
    SmsGenerateResponse,
    SmsMessagesResponse,
    SmsSimulateRequest,
)
from backend.services.email_service import EmailService, _iso_from_ts
from backend.services.sms_service import SmsService
from backend.storage import MailboxConflictError

RATE_LIMIT_MAX = 60
RATE_LIMIT_WINDOW = 60

app = FastAPI(
    title="ArcMail Relay API",
    version="1.1.0",
    description="Open-access ephemeral email and cellular SMS verification engine.",
    docs_url="/openapi-docs",
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

email_service = EmailService()
sms_service = SmsService()
_rate_buckets: Dict[str, Deque[float]] = defaultdict(deque)


def _api_error(code: str, message: str, status: int, details: Optional[dict] = None) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        content={
            "success": False,
            "error": {
                "code": code,
                "message": message,
                "status": status,
                "details": details,
            },
        },
    )


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    path = request.url.path
    if path.startswith("/api/v1") and not path.endswith("/health") and path not in {
        "/api/v1/email/inbound", "/api/v1/email/forwardemail"
    }:
        forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        client_ip = forwarded or (request.client.host if request.client else "127.0.0.1")
        now = time.time()
        bucket = _rate_buckets[client_ip]
        while bucket and now - bucket[0] > RATE_LIMIT_WINDOW:
            bucket.popleft()
        if len(bucket) >= RATE_LIMIT_MAX:
            retry_after = max(1, int(RATE_LIMIT_WINDOW - (now - bucket[0])))
            resp = _api_error(
                code="RATE_LIMIT_EXCEEDED",
                message=f"Rate limit exceeded ({RATE_LIMIT_MAX} requests per {RATE_LIMIT_WINDOW}s). Retry shortly.",
                status=429,
                details={"retry_after_seconds": retry_after, "limit": RATE_LIMIT_MAX},
            )
            resp.headers["Retry-After"] = str(retry_after)
            resp.headers["X-RateLimit-Limit"] = str(RATE_LIMIT_MAX)
            resp.headers["X-RateLimit-Remaining"] = "0"
            return resp
        bucket.append(now)
        response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(RATE_LIMIT_MAX)
        response.headers["X-RateLimit-Remaining"] = str(max(0, RATE_LIMIT_MAX - len(bucket)))
        return response
    return await call_next(request)


@app.get("/api/v1/health")
async def health_check():
    return {
        "success": True,
        "status": "operational",
        "service": "ArcMail Relay",
        "version": "1.1.0",
        "custom_domains": email_service.custom_domains,
        "custom_ttl_seconds": email_service.custom_ttl_seconds,
        "storage": email_service.store.backend_name,
        "rate_limit": {"requests": RATE_LIMIT_MAX, "window_seconds": RATE_LIMIT_WINDOW},
    }


@app.get("/api/v1/email/options")
async def get_email_options():
    return {
        "success": True,
        "options": email_service.get_options_metadata(),
        "custom_domains": email_service.custom_domains,
        "custom_ttl_seconds": email_service.custom_ttl_seconds,
    }


@app.post("/api/v1/email/generate", response_model=EmailGenerateResponse)
async def generate_email(payload: Optional[EmailGenerateRequest] = None):
    body = payload or EmailGenerateRequest()
    try:
        result = await email_service.generate_email(
            custom_domain=body.custom_domain,
            options=body.options,
            username=body.username,
            domain=body.domain,
            reuse_if_active=body.reuse_if_active,
        )
    except MailboxConflictError as exc:
        remaining = max(0, int(exc.expires_at - time.time()))
        return _api_error(
            code="EMAIL_TAKEN",
            message=f"{exc.email} is already active for another ~{max(1, remaining // 3600)}h. Pick a different username.",
            status=409,
            details={
                "email": exc.email,
                "expires_in_seconds": remaining,
                "expires_at": _iso_from_ts(exc.expires_at),
            },
        )
    except ValueError as exc:
        raw = str(exc)
        if ":" in raw:
            code, msg = raw.split(":", 1)
        else:
            code, msg = "INVALID_REQUEST", raw
        return _api_error(code=code, message=msg, status=400)

    return {
        "success": True,
        "email": result["email"],
        "mode": result["mode"],
        "provider": result["provider"],
        "expires_in_seconds": result.get("expires_in_seconds", 3600),
        "expires_at": result.get("expires_at"),
    }


def _verify_svix_signature(raw_body: bytes, headers, secret: str) -> bool:
    svix_id = headers.get("svix-id", "").strip()
    svix_ts = headers.get("svix-timestamp", "").strip()
    svix_sig = headers.get("svix-signature", "").strip()
    if not (svix_id and svix_ts and svix_sig):
        return False
    try:
        ts_int = int(svix_ts)
    except ValueError:
        return False
    if abs(int(time.time()) - ts_int) > 300:
        return False
    raw_secret = secret[6:] if secret.startswith("whsec_") else secret
    try:
        key_bytes = base64.b64decode(raw_secret)
    except Exception:
        return False
    signed_content = f"{svix_id}.{svix_ts}.{raw_body.decode('utf-8', errors='replace')}"
    digest = hmac.new(key_bytes, signed_content.encode("utf-8"), hashlib.sha256).digest()
    expected = base64.b64encode(digest).decode("ascii")
    for part in svix_sig.split():
        if "," not in part:
            continue
        ver, sig_val = part.split(",", 1)
        if ver == "v1" and secrets.compare_digest(sig_val, expected):
            return True
    return False


def _pick_custom_recipient(value) -> Optional[str]:
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        return next(
            (addr for addr in value if isinstance(addr, str) and email_service.is_custom_domain_address(addr)),
            value[0] if value else None,
        )
    return None


async def _fetch_resend_received_email(email_id: str, api_key: str) -> Optional[dict]:
    if not (email_id and api_key):
        return None
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                f"https://api.resend.com/emails/receiving/{email_id}",
                headers={"Authorization": f"Bearer {api_key}", "User-Agent": "ArcMail/1.0"},
            )
            if resp.status_code == 200:
                return resp.json()
    except Exception:
        pass
    return None


async def _forwardemail_source(address: str) -> bool:
    loop = asyncio.get_running_loop()
    for host in ("mx1.forwardemail.net", "mx2.forwardemail.net"):
        try:
            records = await loop.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
        except OSError:
            continue
        if any(address == record[4][0] for record in records):
            return True
    return False


@app.post("/api/v1/email/forwardemail")
async def receive_forwardemail(request: Request):
    # Only trust the edge-set source header on Vercel.
    source = request.headers.get("x-vercel-forwarded-for", "").strip()
    if os.getenv("VERCEL") != "1" or not source or not await _forwardemail_source(source):
        return _api_error("UNAUTHORIZED_WEBHOOK", "Unverified mail server.", 401)
    try:
        payload = await request.json()
        if isinstance(payload, dict) and payload.get("html") is False:
            payload["html"] = None
        body = EmailForwardRequest.model_validate(payload)
    except ValueError:
        return _api_error("INVALID_INBOUND", "Invalid Forward Email payload.", 400)
    # Use SMTP recipients, never the display To header (Bcc and aliases).
    recipients = body.recipients or [body.session.get("recipient")]
    addresses = dict.fromkeys(
        addr.strip().lower() for addr in recipients
        if isinstance(addr, str) and email_service.validate_email(addr.strip())
        and email_service.is_custom_domain_address(addr)
    )
    if not addresses:
        return _api_error("INVALID_INBOUND", "No local recipients.", 400)
    for addr in addresses:
        email_service.ingest_inbound_email(
            to_addr=addr, from_email=body.sender_address(), subject=body.subject,
            text=body.text, html_body=body.html or None,
        )
    return {"success": True, "delivered": len(addresses)}


@app.post("/api/v1/email/inbound")
async def receive_inbound_email(request: Request, payload: EmailInboundRequest):
    raw_body = await request.body()
    expected_secret = os.getenv("INBOUND_WEBHOOK_SECRET", "").strip()
    resend_webhook_secret = os.getenv("RESEND_WEBHOOK_SECRET", "").strip()
    if os.getenv("VERCEL") and not (expected_secret or resend_webhook_secret):
        return _api_error(
            code="WEBHOOK_DISABLED",
            message="Inbound email is not configured.",
            status=503,
        )
    is_resend_event = payload.type == "email.received" and isinstance(payload.data, dict)

    if resend_webhook_secret and (is_resend_event or request.headers.get("svix-signature") or not expected_secret):
        if not _verify_svix_signature(raw_body, request.headers, resend_webhook_secret):
            return _api_error(
                code="UNAUTHORIZED_WEBHOOK",
                message="Invalid Resend webhook signature.",
                status=401,
            )
    elif expected_secret:
        header_secret = request.headers.get("x-arcmail-secret", "").strip()
        auth_header = request.headers.get("authorization", "").strip()
        bearer = auth_header[7:].strip() if auth_header.lower().startswith("bearer ") else ""
        provided = header_secret or bearer
        sig_header = request.headers.get("x-webhook-signature", "").strip()
        hmac_valid = False
        if sig_header:
            expected_sig = hmac.new(expected_secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
            hmac_valid = secrets.compare_digest(sig_header.lower(), expected_sig.lower())
        svix_valid = bool(
            expected_secret.startswith("whsec_")
            and _verify_svix_signature(raw_body, request.headers, expected_secret)
        )
        secret_valid = bool(provided and secrets.compare_digest(provided, expected_secret))
        if not secret_valid and not hmac_valid and not svix_valid:
            return _api_error(
                code="UNAUTHORIZED_WEBHOOK",
                message="Invalid or missing inbound webhook secret.",
                status=401,
            )

    if payload.type and payload.type != "email.received":
        return {"success": True, "ignored": payload.type}

    if is_resend_event:
        rdata = payload.data or {}
        email_id = str(rdata.get("email_id") or "").strip()
        resend_api_key = os.getenv("RESEND_API_KEY", "").strip()
        fetched = await _fetch_resend_received_email(email_id, resend_api_key)
        source_obj = fetched or rdata
        hdrs = source_obj.get("headers") if isinstance(source_obj.get("headers"), dict) else {}
        to_addr = (
            _pick_custom_recipient(source_obj.get("to"))
            or _pick_custom_recipient(rdata.get("to"))
            or _pick_custom_recipient(source_obj.get("received_for"))
            or _pick_custom_recipient(rdata.get("received_for"))
        )
        from_email = hdrs.get("from") or source_obj.get("from") or rdata.get("from")
        subject = source_obj.get("subject") or rdata.get("subject")
        text = source_obj.get("text")
        html_body = source_obj.get("html")
        from_name = payload.from_name
        raw_mime = None
    else:
        envelope = payload.envelope or {}
        hdrs = payload.headers or {}
        env_to = _pick_custom_recipient(envelope.get("to"))
        to_addr = payload.to or payload.recipient or env_to or hdrs.get("to")
        from_email = payload.from_email or payload.sender or envelope.get("from") or hdrs.get("from")
        subject = payload.subject or hdrs.get("subject")
        text = payload.text
        html_body = payload.html
        from_name = payload.from_name
        raw_mime = payload.raw

    try:
        saved = email_service.ingest_inbound_email(
            to_addr=to_addr,
            from_email=from_email,
            from_name=from_name,
            subject=subject,
            text=text,
            html_body=html_body,
            raw_mime=raw_mime,
        )
    except ValueError as exc:
        raw = str(exc)
        code, msg = raw.split(":", 1) if ":" in raw else ("INVALID_INBOUND", raw)
        return _api_error(code=code, message=msg, status=400)

    return JSONResponse(
        status_code=201,
        content={
            "success": True,
            "id": saved["id"],
            "email": saved["to"],
            "otp_code": saved.get("otp_code"),
            "expires_at": saved.get("expires_at"),
        },
    )


@app.get("/api/v1/email/{email}/messages", response_model=EmailMessagesResponse)
async def list_email_messages(email: str):
    if not email_service.validate_email(email):
        return _api_error(
            code="INVALID_EMAIL",
            message="Provided email address is malformed.",
            status=400,
            details={"email": email},
        )
    result = await email_service.list_messages_with_meta(email)
    return {
        "success": True,
        "email": email,
        "count": len(result["messages"]),
        "messages": result["messages"],
        "expires_at": result.get("expires_at"),
        "expires_in_seconds": result.get("expires_in_seconds"),
    }


@app.get("/api/v1/email/{email}/messages/{message_id}", response_model=EmailMessageDetailResponse)
async def get_email_message_detail(email: str, message_id: str):
    if not email_service.validate_email(email):
        return _api_error(
            code="INVALID_EMAIL",
            message="Provided email address is malformed.",
            status=400,
            details={"email": email},
        )
    detail = await email_service.get_message_detail(email, message_id)
    if not detail:
        return _api_error(
            code="MESSAGE_NOT_FOUND",
            message="Email message ID not found in this inbox.",
            status=404,
            details={"email": email, "message_id": message_id},
        )
    return {
        "success": True,
        "email": email,
        "message": detail,
    }


@app.delete("/api/v1/email/{email}")
async def delete_email_mailbox(email: str, messages_only: bool = False):
    if not email_service.validate_email(email):
        return _api_error(
            code="INVALID_EMAIL",
            message="Provided email address is malformed.",
            status=400,
            details={"email": email},
        )
    if messages_only:
        cleared = email_service.clear_mailbox_messages(email)
        return {
            "success": True,
            "email": email,
            "cleared_messages": cleared,
            "deleted": False,
        }
    deleted = email_service.delete_mailbox(email)
    return {
        "success": True,
        "email": email,
        "deleted": deleted,
    }


@app.post("/api/v1/email/{email}/simulate")
async def simulate_email_message(email: str, payload: Optional[EmailSimulateRequest] = None):
    if not email_service.validate_email(email):
        return _api_error(
            code="INVALID_EMAIL",
            message="Provided email address is malformed.",
            status=400,
            details={"email": email},
        )
    body = payload or EmailSimulateRequest()
    created = email_service.simulate_incoming_email(
        email=email,
        sender=body.sender,
        subject=body.subject,
        body_text=body.body_text,
        otp=body.otp,
    )
    return {
        "success": True,
        "email": email,
        "message": created,
    }


@app.get("/api/v1/sms/countries")
async def get_sms_countries():
    return {
        "success": True,
        "countries": sms_service.list_countries(),
    }


@app.post("/api/v1/sms/generate", response_model=SmsGenerateResponse)
async def generate_sms_number(payload: Optional[SmsGenerateRequest] = None):
    body = payload or SmsGenerateRequest()
    if not sms_service.validate_country(body.country):
        return _api_error(
            code="INVALID_COUNTRY",
            message="Unsupported country code. Call GET /api/v1/sms/countries for valid codes.",
            status=400,
            details={"country": body.country},
        )
    generated = await sms_service.generate_number(body.country)
    return {"success": True, **generated}


@app.get("/api/v1/sms/{number}/messages", response_model=SmsMessagesResponse)
async def list_sms_messages(number: str):
    if not sms_service.validate_number(number):
        return _api_error(
            code="INVALID_NUMBER",
            message="Phone number must be in E.164 format (e.g. +46701234567).",
            status=400,
            details={"number": number},
        )
    normalized = sms_service.normalize_number(number)
    messages = await sms_service.list_messages(normalized)
    return {
        "success": True,
        "number": normalized,
        "count": len(messages),
        "messages": messages,
    }


@app.post("/api/v1/sms/{number}/simulate")
async def simulate_sms_message(number: str, payload: Optional[SmsSimulateRequest] = None):
    if not sms_service.validate_number(number):
        return _api_error(
            code="INVALID_NUMBER",
            message="Phone number must be in E.164 format (e.g. +46701234567).",
            status=400,
            details={"number": number},
        )
    body = payload or SmsSimulateRequest()
    normalized = sms_service.normalize_number(number)
    created = sms_service.simulate_incoming_sms(
        number=normalized,
        sender=body.sender,
        text=body.text,
        otp=body.otp,
    )
    return {
        "success": True,
        "number": normalized,
        "message": created,
    }


FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
