# Changelog

All notable changes to **ArcMail** are documented in this file.

## [1.0.0] - 2026-12-08

### Added
- FastAPI REST API under `/api/v1/*` with Pydantic validation, standardized error payloads, and `60 req / 60s` IP rate limiting.
- Live disposable email integration via **Mail.tm** (`@euploading.com`) and **GuerrillaMail** (`@sharklasers.com`, `@guerrillamailblock.com`, `@grr.la`, `@pokemail.net`) with automatic OTP extraction and sanitized HTML / plain-text reader.
- Live public SMS routing across **GB (`+44`)**, **FI (`+358`)**, and **NL (`+31`)** with pool verification and space-separated OTP parsing.
- Interactive API playground (`/api-docs`) with live request execution and synced `cURL`, `JS`, `Python`, and `Node` snippets.
- React + Vite + Tailwind CSS UI featuring a floating pill navbar, architectural Perlin flow-field canvas backdrop, SVG film grain overlay, and Docker production packaging (`Dockerfile`, `docker-compose.yml`).
