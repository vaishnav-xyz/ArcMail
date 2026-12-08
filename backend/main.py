import time
from collections import defaultdict, deque
from pathlib import Path
from typing import Deque, Dict, Optional

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from backend.models import (
    EmailGenerateRequest,
    EmailGenerateResponse,
    EmailMessageDetailResponse,
    EmailMessagesResponse,
    EmailSimulateRequest,
    SmsGenerateRequest,
    SmsGenerateResponse,
    SmsMessagesResponse,
    SmsSimulateRequest,
)
from backend.services.email_service import EmailService
from backend.services.sms_service import SmsService

RATE_LIMIT_MAX = 60
RATE_LIMIT_WINDOW = 60

app = FastAPI(
    title="ArcMail Relay API",
    version="1.0.0",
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
    if path.startswith("/api/v1") and not path.endswith("/health"):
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
        "version": "1.0.0",
        "rate_limit": {"requests": RATE_LIMIT_MAX, "window_seconds": RATE_LIMIT_WINDOW},
    }


@app.get("/api/v1/email/options")
async def get_email_options():
    return {
        "success": True,
        "options": email_service.get_options_metadata(),
    }


@app.post("/api/v1/email/generate", response_model=EmailGenerateResponse)
async def generate_email(payload: Optional[EmailGenerateRequest] = None):
    body = payload or EmailGenerateRequest()
    result = await email_service.generate_email(
        custom_domain=body.custom_domain,
        options=body.options,
    )
    return {
        "success": True,
        "email": result["email"],
        "mode": result["mode"],
        "provider": result["provider"],
        "expires_in_seconds": 3600,
    }


@app.get("/api/v1/email/{email}/messages", response_model=EmailMessagesResponse)
async def list_email_messages(email: str):
    if not email_service.validate_email(email):
        return _api_error(
            code="INVALID_EMAIL",
            message="Provided email address is malformed.",
            status=400,
            details={"email": email},
        )
    messages = await email_service.list_messages(email)
    return {
        "success": True,
        "email": email,
        "count": len(messages),
        "messages": messages,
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
