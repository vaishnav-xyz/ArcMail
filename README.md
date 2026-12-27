<div align="center">

# ArcMail

**Open-Source 24h Custom Domain Disposable Email, Live Virtual SMS & Zero-Key OTP REST API**

[![Live Demo](https://img.shields.io/badge/Live-arcmail.vaishnav.fun-2EE59D?style=for-the-badge&logo=netlify&logoColor=white)](https://arcmail.vaishnav.fun)
[![License: MIT](https://img.shields.io/badge/License-MIT-38BDF8?style=for-the-badge)](LICENSE)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)](backend/main.py)
[![React](https://img.shields.io/badge/Frontend-React%20%2B%20Vite-61DAFB?style=for-the-badge&logo=react&logoColor=black)](frontend/src/App.jsx)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)](Dockerfile)

<img src="frontend/public/og-image.png" alt="ArcMail — Instant 24h Disposable Inbox and Live Virtual SMS" width="760" />

[Live App](https://arcmail.vaishnav.fun) • [API Playground](https://arcmail.vaishnav.fun/api-docs) • [Virtual SMS](https://arcmail.vaishnav.fun/sms) • [Report Bug](https://github.com/vaishnav-xyz/ArcMail/issues)

</div>

---

## Overview

**ArcMail** is a self-hostable temporary email and virtual SMS verification platform powered by **FastAPI**, **React + Tailwind CSS**, and **SQLite / PostgreSQL**. Create custom usernames or unguessable random burner addresses on your own domain with automatic 24-hour expiration, catch verification OTPs in real time, and automate flows through a zero-key REST API.

## Key Features

- **Custom 24h Domain Mailboxes (`/`, `/inbox/:email`)**: Claim custom handles (e.g. `alex@mail.vaishnav.fun`) or generate pronounceable two-word-6-digit random addresses (`kavelo-miratu-482910@mail.vaishnav.fun`) with live `24h` TTL countdown, unread badge, early **Burn**, and automatic database cleanup.
- **Zero-Cost Custom Domain Inbound Webhooks (`POST /api/v1/email/inbound`)**:
  - **Resend Inbound** (`email.received` + Svix HMAC-SHA256 verification)
  - **Cloudflare Email Routing Worker** ([`cloudflare/email-worker.js`](cloudflare/email-worker.js))
  - **ForwardEmail / Raw MIME RFC 5322** JSON webhooks (`X-ArcMail-Secret` / `X-Webhook-Signature`)
- **Multi-Provider Fallback Relays**: Built-in support for **Mail.tm** (`@euploading.com`) and **GuerrillaMail** (`@sharklasers.com`, `@guerrillamailblock.com`, `@grr.la`, `@pokemail.net`).
- **Live Virtual SMS Numbers (`/sms`)**: Real public SMS verification lines across the **UK (`+44`)**, **Finland (`+358`)**, and **Netherlands (`+31`)** with 15s auto-polling and OTP extraction.
- **OTP Extraction & Sandboxed HTML Viewer**: Automatically extracts 4–8 digit verification codes and renders sanitized HTML (`Dark` / `Paper` themes) inside an isolated `<iframe sandbox="" />`.
- **Resilient Storage ([`backend/storage.py`](backend/storage.py))**: Uses SQLite by default with zero setup, automatically switches to PostgreSQL when `DATABASE_URL` is configured (forcing IPv4 resolution when available), and safely falls back to SQLite if Postgres is unreachable.

## Project Structure

```text
ArcMail/
├── backend/
│   ├── services/
│   │   ├── email_service.py    # Custom 24h domain, MIME parsing, Mail.tm, GuerrillaMail, OTPs
│   │   └── sms_service.py      # Live public SMS pool validation & message parsing
│   ├── main.py                 # FastAPI app, rate-limit middleware, inbound webhook, SPA host
│   ├── models.py               # Pydantic request/response schemas
│   ├── storage.py              # SQLite / PostgreSQL 24h mailbox store with IPv4 & fallback
│   ├── requirements.txt        # Python dependencies
│   └── test_api.py             # Storage expiry, inbound webhook, and API integration tests
├── cloudflare/
│   └── email-worker.js         # Zero-dependency Cloudflare Email Worker forwarder
├── frontend/
│   ├── public/                 # og-image.png, robots.txt, sitemap.xml, site.webmanifest
│   └── src/
│       ├── components/         # Navbar, Footer, NewInboxModal, BurnInboxModal, LandingSections
│       ├── pages/              # TempMailPage, TempSmsPage, ApiDocsPage
│       ├── App.jsx             # Client-side router & dynamic SEO tags
│       └── index.css           # Tailwind base & glass surface tokens
├── .env.example                # Safe placeholder environment variables template
├── Dockerfile                  # Multi-stage Node + Python production build
├── render.yaml                 # Render Blueprint definition
└── netlify.toml                # Netlify frontend build & /api/* proxy rules
```

## Quick Start

### 1. Local Production Mode

```bash
cp .env.example .env
pip install -r backend/requirements.txt
cd frontend && npm install && npm run build && cd ..
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000/`.

### 2. Development Mode (Hot Reload)

Terminal 1 (FastAPI):
```bash
python -m uvicorn backend.main:app --reload --port 8000
```

Terminal 2 (Vite dev server):
```bash
cd frontend && npm run dev
```

Open `http://localhost:5173/` (Vite proxies `/api/*` to `http://127.0.0.1:8000`).

### 3. Docker

```bash
docker compose up -d --build
```

## Environment Variables

Copy [`.env.example`](.env.example) and keep real secrets out of Git (only store them in `.env` locally or your host dashboard):

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `CUSTOM_MAIL_DOMAINS` | No | `mail.vaishnav.fun` | Comma-separated custom domains/subdomains for 24h inboxes |
| `CUSTOM_MAIL_TTL_SECONDS` | No | `86400` | Mailbox lifetime in seconds (`86400` = 24 hours) |
| `RESEND_API_KEY` | For Resend | — | Full-access Resend key (`re_...`) to fetch inbound email bodies |
| `RESEND_WEBHOOK_SECRET` | For Resend | — | Svix signing secret (`whsec_...`) from Resend Webhooks |
| `INBOUND_WEBHOOK_SECRET` | Optional | — | Shared secret / HMAC key for Worker or generic webhooks |
| `DATABASE_URL` | Optional | SQLite | Use pooled PostgreSQL for persistent custom inboxes on Vercel |

## Custom Domain Mail Setup (Resend Inbound Free Tier + Vercel)

Use a subdomain such as `mail.vaishnav.fun` so root domain mail (`@vaishnav.fun`) stays untouched.

1. Create a free account at [Resend](https://resend.com) and add `mail.vaishnav.fun` under **Domains** (verify DNS records in Cloudflare).
2. Enable **Receiving** on `mail.vaishnav.fun` and add its `MX` record under `mail` in Cloudflare DNS.
3. Generate a **Full access** API key (`RESEND_API_KEY`) and add a Webhook pointing to `https://arcmail-api.vercel.app/api/v1/email/inbound` subscribed to **`email.received`** (`RESEND_WEBHOOK_SECRET`).
4. Set those environment variables in Vercel production and redeploy. Inbound delivery stays disabled on Vercel until a webhook secret is configured.

*(Alternative: [`cloudflare/email-worker.js`](cloudflare/email-worker.js) forwards raw MIME email with `INBOUND_WEBHOOK_SECRET` when routing an apex domain directly in Cloudflare Email Routing.)*

## Deployment (Vercel + Netlify)

1. Import the repository root into Vercel using FastAPI. Keep the root `requirements.txt` in sync with `backend/requirements.txt`. Set `DATABASE_URL` and verify that `/api/v1/health` reports `postgres`. SQLite storage is temporary and local to each function instance.
2. **Frontend on Netlify**: Import `vaishnav-xyz/ArcMail` ([`netlify.toml`](netlify.toml) sets `base = "frontend"`, `command = "npm run build"`, `publish = "dist"`, and proxies `/api/*` to the Vercel backend).

## API Overview

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Health status, custom domains, storage backend, and rate limits |
| `GET` | `/api/v1/email/options` | Available provider keys and `custom_domains` |
| `POST` | `/api/v1/email/generate` | Provision random or custom 24h inbox (`{ username, domain, reuse_if_active }`) |
| `POST` | `/api/v1/email/inbound` | Receive Resend, Worker, ForwardEmail, or raw MIME inbound email |
| `GET` | `/api/v1/email/{email}/messages` | Poll inbox messages, TTL expiry, and extracted OTP codes |
| `GET` | `/api/v1/email/{email}/messages/{message_id}` | Fetch sanitized HTML and plain-text email body |
| `DELETE` | `/api/v1/email/{email}` | Delete mailbox completely or clear messages (`?messages_only=true`) |
| `POST` | `/api/v1/email/{email}/simulate` | Inject a local test verification email |
| `GET` | `/api/v1/sms/countries` | Supported live SMS countries (`GB`, `FI`, `NL`) |
| `POST` | `/api/v1/sms/generate` | Allocate an active public E.164 phone number |
| `GET` | `/api/v1/sms/{number}/messages` | Poll incoming SMS messages and OTP codes |

## Running Tests

```bash
python -m backend.test_api
```

## Security

Never commit `.env`, API keys (`re_...`, `whsec_...`), or database URLs. See [`SECURITY.md`](SECURITY.md) for vulnerability reporting guidelines.

## Contributing & License

Contributions are welcome—see [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md). Licensed under the [MIT License](LICENSE).
