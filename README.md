# ArcMail

Disposable email inbox, virtual SMS routing, and open-access REST API powered by **FastAPI** and **React + Vite + Tailwind CSS**.

Live URL: `https://arcmail.vaishnav.fun`

## Features

- **Custom 24h Domain Inbox (`/`)**: Create custom usernames or random addresses on your own subdomain (e.g. `alex@mail.vaishnav.fun`) with automatic 24-hour expiration (`86400s`), SQLite/PostgreSQL storage, live TTL countdown, and Cloudflare Email Worker inbound routing.
- **Disposable Relay Providers (`/`)**: Built-in fallback relays backed by **Mail.tm** (`@euploading.com`) and **GuerrillaMail** (`@sharklasers.com`, `@guerrillamailblock.com`, `@grr.la`, `@pokemail.net`), with provider filtering, local mailbox history, automatic OTP extraction, sandboxed HTML / Plain-Text preview (`Dark` and `Paper` themes), early burn, and a local OTP test trigger.
- **Virtual SMS Numbers (`/sms`)**: Active public lines across the **United Kingdom (`+44`)**, **Finland (`+358`)**, and **Netherlands (`+31`)** via AnonymSMS, auto-polling every 15s with OTP parsing and local simulation support.
- **API Reference & Playground (`/api-docs`)**: Zero-key REST API under `/api/v1/*`, live interactive tester, synced `cURL` / `JavaScript` / `Python` / `Node` snippets, standardized error codes, and IP rate limiting (`60 requests / 60s`).

## Project Structure

```text
ArcMail/
├── backend/
│   ├── services/
│   │   ├── email_service.py    # Mail.tm, GuerrillaMail, OTP extraction & HTML sanitization
│   │   └── sms_service.py      # Live public SMS pool validation & message parsing
│   ├── main.py                 # FastAPI app, rate-limiting middleware, SPA static serving
│   ├── models.py               # Pydantic request/response schemas
│   ├── requirements.txt        # Python dependencies
│   └── test_api.py             # End-to-end API integration checks
├── frontend/
│   ├── src/
│   │   ├── components/         # Navbar, Footer, ArcLogo, CopyChip, OrbitalBackdrop
│   │   ├── lib/api.js          # Fetch wrapper & relative time helper
│   │   ├── pages/              # TempMailPage, TempSmsPage, ApiDocsPage
│   │   ├── App.jsx             # Client-side router & shell
│   │   ├── index.css           # Tailwind base & surface styles
│   │   └── main.jsx            # React entrypoint
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   └── vite.config.js
├── Dockerfile
├── docker-compose.yml
├── CHANGELOG.md
├── CODE_OF_CONDUCT.md
├── CONTRIBUTING.md
├── LICENSE
├── README.md
└── SECURITY.md
```

## Quick Start

### Single-Server Production Mode

```bash
pip install -r backend/requirements.txt
cd frontend
npm install
npm run build
cd ..
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000/`.

### Development Mode (Hot Reload)

Terminal 1 (FastAPI):
```bash
python -m uvicorn backend.main:app --reload --port 8000
```

Terminal 2 (Vite dev server):
```bash
cd frontend
npm run dev
```

Open `http://localhost:5173/` (Vite proxies `/api/*` to `http://127.0.0.1:8000`).

### Docker

```bash
docker compose up -d --build
```

### Deploy on Render + Netlify (Recommended Hybrid)

1. **Backend on Render**:
   - Connect `vaishnav-xyz/ArcMail` on [Render](https://render.com) using **New → Blueprint** (`render.yaml`) or **Web Service (Docker)** with health check `/api/v1/health`.
   - Note your live Render URL (for example `https://arcmail.onrender.com`).
2. **Frontend on Netlify**:
   - Import `vaishnav-xyz/ArcMail` on [Netlify](https://app.netlify.com) (`netlify.toml` configures `base = "frontend"`, `command = "npm run build"`, `publish = "dist"`, and SPA fallback).
   - If your Render URL differs from `https://arcmail.onrender.com`, update the `/api/*` target in `netlify.toml` (or set `VITE_API_BASE` in Netlify **Environment variables** to your Render URL).
   - Add `arcmail.vaishnav.fun` under Netlify **Domain management** and point your DNS `CNAME` to your Netlify site.

### Deploy All-in-One on Render

1. Push or connect the `vaishnav-xyz/ArcMail` repository on [Render](https://render.com).
2. Choose **New → Blueprint** (uses `render.yaml` automatically) or **New → Web Service** with **Runtime: Docker** and **Health Check Path: `/api/v1/health`**.
3. Render automatically injects `$PORT`; `Dockerfile` binds `uvicorn` to `0.0.0.0:${PORT:-8000}`.
4. Optional: Add `arcmail.vaishnav.fun` under **Settings → Custom Domains** and point your DNS `CNAME` record to your Render service URL.

### Custom 24h Domain Mail Setup (Resend Inbound Free Tier + Render)

Use a subdomain such as `mail.vaishnav.fun` so your root domain email (e.g. Hostinger `@vaishnav.fun`) remains untouched.

1. **Create a Free Resend Account & Verify `mail.vaishnav.fun`**:
   - Sign up free at [Resend](https://resend.com) (no credit card required, supports `.fun` domains and catch-all subdomain receiving up to 100 emails/day).
   - Under **Domains → Add Domain**, enter `mail.vaishnav.fun`, add the DNS records Resend gives you in Cloudflare, and enable **Receiving** (adds one `MX` record on `mail` in Cloudflare).
   - Create an API key with receiving/read permission (`RESEND_API_KEY`).
   - Under **Webhooks → Add Webhook**, set Endpoint URL to `https://arcmail-12d0.onrender.com/api/v1/email/inbound` and subscribe to **`email.received`**. Copy the signing secret (`whsec_...`).
2. **Configure Render Environment Variables**:
   - `CUSTOM_MAIL_DOMAINS`: `mail.vaishnav.fun`
   - `CUSTOM_MAIL_TTL_SECONDS`: `86400`
   - `RESEND_API_KEY`: `re_...` *(used to fetch incoming email HTML/text bodies from `email.received`)*
   - `RESEND_WEBHOOK_SECRET`: `whsec_...` *(verifies Svix webhook signatures)*
   - `DATABASE_URL` *(optional)*: PostgreSQL URL (Neon / Supabase / Render Postgres) to persist 24h inboxes across Render redeploys; defaults to SQLite when omitted.

*(Alternative: [`cloudflare/email-worker.js`](cloudflare/email-worker.js) can forward raw MIME email with `INBOUND_WEBHOOK_SECRET` when using Cloudflare Email Routing on an apex domain.)*

## API Overview

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Health status, custom domains, storage backend, and rate limits |
| `GET` | `/api/v1/email/options` | Available email provider keys and configured `custom_domains` |
| `POST` | `/api/v1/email/generate` | Provision a random or custom 24h email (`{ username, domain }`) |
| `POST` | `/api/v1/email/inbound` | Receive forwarded raw MIME / JSON email from Cloudflare Worker |
| `GET` | `/api/v1/email/{email}/messages` | Poll inbox messages, TTL expiry, and extracted OTP codes |
| `GET` | `/api/v1/email/{email}/messages/{message_id}` | Fetch sanitized HTML and plain-text email body |
| `DELETE` | `/api/v1/email/{email}` | Delete a mailbox and its messages early |
| `POST` | `/api/v1/email/{email}/simulate` | Inject a local test verification email |
| `GET` | `/api/v1/sms/countries` | Supported live SMS countries (`GB`, `FI`, `NL`) |
| `POST` | `/api/v1/sms/generate` | Allocate an active public E.164 phone number |
| `GET` | `/api/v1/sms/{number}/messages` | Poll incoming SMS messages and OTP codes |
| `POST` | `/api/v1/sms/{number}/simulate` | Inject a local test verification SMS |

## Running Tests

```bash
python -m backend.test_api
```

## License

Licensed under the [MIT License](LICENSE).
