from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class EmailGenerateRequest(BaseModel):
    custom_domain: Optional[bool] = Field(
        default=None,
        description="True for custom/live domains, False for alias-only modes, None for any enabled rule.",
    )
    options: Optional[List[str]] = Field(
        default=None,
        description="Granular rule keys: custom_domain, dot_alias, plus_alias, alt_domain.",
    )


class EmailSimulateRequest(BaseModel):
    sender: str = Field(default="security@arc-verify.io")
    subject: str = Field(default="Your verification code")
    body_text: Optional[str] = Field(default=None)
    otp: Optional[str] = Field(default=None)


class EmailMessageSummary(BaseModel):
    id: str
    sender: str
    sender_name: str
    subject: str
    preview: str
    received_at: str
    otp_code: Optional[str] = None
    is_read: bool = False
    source: str = "relay"


class EmailMessageDetail(EmailMessageSummary):
    to: str
    text_body: str
    html_body: str


class EmailGenerateResponse(BaseModel):
    success: bool = True
    email: str
    mode: str
    provider: str
    expires_in_seconds: int = 3600


class EmailMessagesResponse(BaseModel):
    success: bool = True
    email: str
    count: int
    messages: List[EmailMessageSummary]


class EmailMessageDetailResponse(BaseModel):
    success: bool = True
    email: str
    message: EmailMessageDetail


class SmsGenerateRequest(BaseModel):
    country: Optional[str] = Field(
        default=None,
        description="ISO country code (SE, GB, FI, DK, BE, DE, NL) or None for random.",
    )


class SmsSimulateRequest(BaseModel):
    sender: str = Field(default="ArcAuth")
    text: Optional[str] = Field(default=None)
    otp: Optional[str] = Field(default=None)


class SmsMessage(BaseModel):
    id: str
    sender: str
    text: str
    received_at: str
    otp_code: Optional[str] = None
    source: str = "gateway"


class SmsGenerateResponse(BaseModel):
    success: bool = True
    number: str
    country: str
    country_name: str
    dial_code: str
    carrier: str


class SmsMessagesResponse(BaseModel):
    success: bool = True
    number: str
    count: int
    messages: List[SmsMessage]


class ErrorDetail(BaseModel):
    code: str
    message: str
    status: int
    details: Optional[Dict[str, Any]] = None


class ErrorResponse(BaseModel):
    success: bool = False
    error: ErrorDetail
