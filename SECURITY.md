# Security Policy

## Reporting a Vulnerability

If you discover a security issue in **ArcMail** (for example, an HTML sanitization bypass in email rendering, XSS, SSRF, or rate-limit bypass), please report it privately through GitHub Security Advisories or contact the repository maintainer directly rather than opening a public issue.

Please include:
- A clear description of the issue and affected file(s)
- Minimal reproduction steps or payload
- Potential impact

## Scope & Security Notes

- **HTML Email Rendering**: Incoming HTML emails are sanitized in `backend/services/email_service.py` (`sanitize_html`) and rendered inside a sandboxed `<iframe sandbox="" />` in `frontend/src/pages/TempMailPage.jsx`.
- **Public SMS Numbers**: Numbers allocated under `/sms` use shared public gateways. Never use public virtual numbers for sensitive personal accounts, banking, or private credentials.
- **Disposable Inboxes**: Temporary mailboxes are ephemeral and unauthenticated by design. Do not send confidential data to disposable addresses.
