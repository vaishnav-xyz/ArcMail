from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field


class EmailGenerateRequest(BaseModel):
    custom_domain: Optional[bool] = Field(
        default=None,
        description="True for Mail.tm, False for Guerrilla relays, None for enabled rules.",
    )
    options: Optional[List[str]] = Field(
        default=None,
        description="Granular rule keys: custom_24h, mailtm, sharklasers, guerrilla, grr_la.",
    )
    username: Optional[str] = Field(
        default=None,
        description="Custom local-part handle (e.g. 'alex') on an active custom domain.",
    )
    domain: Optional[str] = Field(
        default=None,
        description="Target custom domain (e.g. 'mail.vaishnav.fun').",
    )
    reuse_if_active: bool = Field(
        default=False,
        description="If true, return the active custom mailbox when it already exists.",
    )


class EmailForwardRequest(BaseModel):
    recipients: list[str] = Field(default_factory=list)
    session: dict = Field(default_factory=dict)
    sender: dict | str | None = Field(default=None, alias="from")
    subject: Optional[str] = None
    text: Optional[str] = None
    html: Optional[str] = None

    def sender_address(self) -> Optional[str]:
        if isinstance(self.sender, str):
            return self.sender
        if isinstance(self.sender, dict) and isinstance(self.sender.get("text"), str):
            return self.sender["text"]
        sender = self.session.get("sender")
        return sender if isinstance(sender, str) else None


class EmailInboundRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="ignore")

    to: Optional[str] = Field(default=None)
    recipient: Optional[str] = Field(default=None)
    from_email: Optional[str] = Field(default=None, alias="from")
    from_name: Optional[str] = Field(default=None)
    sender: Optional[str] = Field(default=None)
    subject: Optional[str] = Field(default=None)
    text: Optional[str] = Field(default=None)
    html: Optional[str] = Field(default=None)
    raw: Optional[str] = Field(default=None)
    envelope: Optional[Dict[str, Any]] = Field(default=None)
    headers: Optional[Dict[str, Any]] = Field(default=None)
    type: Optional[str] = Field(default=None)
    data: Optional[Dict[str, Any]] = Field(default=None)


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
    expires_in_seconds: int = 86400
    expires_at: Optional[str] = None


class EmailMessagesResponse(BaseModel):
    success: bool = True
    email: str
    count: int
    messages: List[EmailMessageSummary]
    expires_at: Optional[str] = None
    expires_in_seconds: Optional[int] = None


class EmailMessageDetailResponse(BaseModel):
    success: bool = True
    email: str
    message: EmailMessageDetail


class SmsGenerateRequest(BaseModel):
    country: Optional[str] = Field(
        default=None,
        description="ISO country code (GB, FI, NL) or None for random.",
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
