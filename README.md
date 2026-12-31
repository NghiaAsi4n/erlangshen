# Erlang Shen

[![CI](https://github.com/NghiaAsi4n/erlangshen/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/NghiaAsi4n/erlangshen/actions/workflows/ci.yml)

**Local-First AI Film & Video Creation Platform** — an editorial-grade web platform, distributed microservices control plane, native **Tauri v2** desktop studio, and local **Python / FFmpeg** media engine.

> *Every film already holds its story. Erlang Shen finds it, scripts it, and gives it a voice — without uploading gigabytes of raw footage to the cloud.*

---

## Architecture Overview

```mermaid
flowchart TD
    subgraph Clients["Client Layer"]
        Web["Web App & Portal\nNext.js 15 · Tailwind v4 · GSAP"]
        Desktop["Desktop Studio\nTauri v2 (Rust + React)"]
        Engine["Local Media Engine\nPython 3.12 · FastAPI · FFmpeg"]
    end

    subgraph Edge["API Gateway"]
        GW["api-gateway (:8080)\n/api/v1/* Routing · JWT · CORS"]
    end

    subgraph Microservices["Backend Microservices"]
        Auth["auth-service (:8081)\nJWT · PIN OTP · Sessions · Desktop Flow"]
        License["license-service (:8082)\nPlans · HWID Devices · AI Quota"]
        Catalog["catalog-service (:8083)\nSystem Config · Releases · Feedback"]
        AI["ai-gateway-service (:8084)\nLLM Scripting · Vbee / Edge-TTS"]
    end

    subgraph Storage["Data & Cache"]
        PG[("PostgreSQL 16\nauth_db · license_db · catalog_db")]
        Redis[("Redis 7\nOTP · Desktop Flow · Rate Limit")]
    end

    Web -->|"HTTPS /api/v1/*"| GW
    Desktop -->|"HTTPS /api/v1/*"| GW
    Desktop <-->|"Loopback :18920"| Engine
    Desktop -.->|"Browser Pairing (?desktop_flow=)"| Web

    GW --> Auth
    GW --> License
    GW --> Catalog
    GW --> AI

    Auth --> PG
    Auth --> Redis
    License --> PG
    License --> Redis
    Catalog --> PG
    AI -->|"Quota Deduction"| License
```

---

## Repository Structure

```text
erlang-shen/
├── apps/
│   ├── web/                     # Next.js 15 (App Router + Turbopack) Landing, Portal & Admin Console
│   ├── desktop/                 # Tauri v2 (Rust + React + Vite) Claude-style AI Director Studio
│   └── local-engine/            # Python 3.12 FastAPI + CLI local video ingestion, scene detection & FFmpeg export
├── services/
│   ├── api-gateway/             # Domain reverse proxy, JWT verification, CORS & admin overview aggregator
│   ├── auth-service/            # Identity, 2-step PIN registration, password reset, sessions & desktop pairing
│   ├── license-service/         # Subscription tiers (Plus/Pro/Ultra), HWID workstation licensing & AI quota
│   ├── catalog-service/         # Public system metadata, release artifacts, locale detection & feedback
│   └── ai-gateway-service/      # Python FastAPI gateway for LLM script generation & Vbee/Edge-TTS synthesis
├── packages/
│   └── contracts/               # Shared browser-safe TypeScript contracts (@erlangshen/contracts & /node)
├── infra/
│   └── postgres/init.sql        # Isolated schemas per microservice (auth_db, license_db, catalog_db)
├── scripts/
│   ├── start-backend.ps1        # Launch all microservices + local engine in one command (Windows)
│   └── verify-e2e.ps1           # End-to-end live integration test suite across all 6 backend processes
└── docker-compose.yml           # Full container stack (PostgreSQL, Redis, 5 Microservices)
```

---

## Service Matrix

| Component | Stack | Default Port | Health Endpoint |
| :--- | :--- | :---: | :--- |
| **Web App & Portal** | Next.js 15, React 19, Tailwind CSS v4, GSAP | `3000` | `GET /` |
| **Desktop Studio UI** | Tauri v2 (Rust), Vite 6, React 19, Tailwind CSS v4 | `1420` (dev) | Native Window |
| **API Gateway** | Node.js, TypeScript, Hono | `8080` | `GET /health` |
| **Auth Service** | Node.js, TypeScript, Hono, JWT, bcrypt | `8081` | `GET /health` |
| **License Service** | Node.js, TypeScript, Hono | `8082` | `GET /health` |
| **Catalog Service** | Node.js, TypeScript, Hono | `8083` | `GET /health` |
| **AI Gateway Service** | Python 3.12, FastAPI, Uvicorn | `8084` | `GET /health` |
| **Local Media Engine** | Python 3.12, FastAPI, FFmpeg / ffprobe | `18920` | `GET /health` |

---

## Prerequisites

- **Node.js** `>= 22.12` and **npm** `>= 10`
- **Python** `>= 3.12`
- **Rust** (`cargo` / `rustc`) and platform build tools for Tauri v2:
  - **Windows**: Visual Studio 2022 Build Tools (Desktop development with C++) + WebView2
  - **macOS**: Xcode Command Line Tools
  - **Linux**: `libwebkit2gtk-4.1-dev`, `libssl-dev`, `libgtk-3-dev`
- **Docker & Docker Compose** (recommended for containerized microservices with PostgreSQL & Redis)
- **FFmpeg & ffprobe** on `PATH` (optional for dev, required for local scene detection and MP4 timeline export; e.g. `winget install Gyan.FFmpeg`)

---

## Configuration

Copy `.env.example` to `.env` and set production secrets before deployment:

```bash
cp .env.example .env
```

Key environment variables:

| Variable | Description |
| :--- | :--- |
| `NODE_ENV` | Anything other than `development` / `test` is treated as production, including unset. Development mode returns PINs in API responses and seeds public accounts. |
| `JWT_SECRET` | **Required in production** (min 32 characters, not the dev default). Verified by every Node service. |
| `INTERNAL_SERVICE_SECRET` | **Required in production** (same rules). Authenticates `/internal/*` routes and the user id the gateway passes to `ai-gateway-service`. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | First admin, created on an empty store outside development. |
| `CORS_ORIGINS` | Comma-separated browser origins allowed by the gateway. Defaults to the local web and desktop apps. |
| `TRUST_PROXY` | Set to `true` behind a reverse proxy that appends `X-Forwarded-For`; otherwise all clients share one rate limit. |
| `HOST` | Interface a Node service listens on (default `127.0.0.1`). |
| `ERLANGSHEN_ENGINE_TOKEN` | Optional override for the local engine token (see below). |
| `DATABASE_URL` | PostgreSQL connection string (each service isolates data into its own schema). |
| `REDIS_URL` | Redis connection string for OTP PINs, `desktop_flow` TTL tokens, and rate limiting. |
| `NEXT_PUBLIC_API_URL` | Public URL of `api-gateway` (default: `http://localhost:8080/api/v1`). |
| `OPENAI_API_KEY` / `GEMINI_API_KEY` | Optional LLM provider keys for `ai-gateway-service` (falls back to deterministic offline mode when unset). |
| `VBEE_APP_ID` / `VBEE_API_TOKEN` | Optional Vbee TTS credentials for Vietnamese narration synthesis. |
| `AUTH_DATA_FILE` | Optional JSON persistence path when running `auth-service` locally without PostgreSQL. |

---

## Quick Start

### 1. Install Dependencies & Build Shared Contracts

```bash
npm install
npm run build:contracts
npm run build:services
```

Install Python dependencies for `ai-gateway-service` and `local-engine`:

```bash
pip install -r services/ai-gateway-service/requirements.txt
pip install -r apps/local-engine/requirements.txt
```

### 2. Start Backend Microservices

**Option A — Docker Compose (Production-like with PostgreSQL & Redis):**

```bash
docker compose up -d --build
```

**Option B — Local Host (Windows PowerShell):**

```powershell
.\scripts\start-backend.ps1
```

### 3. Start Web Application

```bash
# Development (Turbopack)
npm run dev:web

# Production
npm run build:web
npm run start --workspace=@erlangshen/web
```

Open `http://localhost:3000`.

### 4. Start Desktop Studio (Tauri v2 Native App)

```bash
npm run dev:desktop
```

To build a distributable desktop installer (`.exe` NSIS on Windows, `.dmg` on macOS):

```bash
npm run tauri:build --workspace=@erlangshen/desktop
```

### 5. Local Media Engine CLI

Every engine route except `/health` requires an `x-engine-token` header. The engine creates the token on first start in `%APPDATA%\ErlangShen\engine-token` (`~/ErlangShen/engine-token` elsewhere) and the desktop app reads it from there. To use the engine from the browser preview (`npm run dev --workspace=@erlangshen/desktop`), put the same value in `apps/desktop/.env.local` as `VITE_ENGINE_TOKEN`.

```bash
cd apps/local-engine
python cli.py health
python cli.py serve --host 127.0.0.1 --port 18920
```

---

## Key Features & Flows

- **Editorial Monochrome Web Platform**: Landing page with scaled architectural grid (`1600x832`), `/pricing` (`Plus` / `Pro` / `Ultra` monthly & annual billing), `/download` (dynamic release artifacts + SHA-256 verification commands), `/updates`, `/support`, `/portal` (Overview, Licensed Devices, Active Sessions, Account Preferences), and `/admin` (Control Plane with HWID ban/unban and feedback triage).
- **Browser-to-Desktop Auth Pairing (`desktop_flow`)**: Desktop initiates a short-lived pairing session with its SHA-256 hardware ID (`get_machine_hwid`), opens `/?desktop_flow=<id>` in the system browser, redirects to `/desktop-auth`, and polls for one-time JWT pickup followed by automatic HWID workstation registration.
- **Claude-Style Desktop Director Studio**: Collapsible sidebar with expandable `Projects` folders, offline server status banners, `Update Now` progress ring, chat-first AI Director composer, and split-view `Studio Panel` (`Scenes`, `Script`, `Voice`, `Timeline & FFmpeg Export`).

---

## Verification & Testing

Run unit tests across all TypeScript and Python services:

```bash
# TypeScript microservices (Vitest)
npm run test:services

# Python services (Pytest)
PYTHONPATH=services/ai-gateway-service pytest services/ai-gateway-service/tests/test_main.py
PYTHONPATH=apps/local-engine pytest apps/local-engine/tests/test_main.py
```

Run production builds and Rust typecheck:

```bash
npm run build:contracts
npm run build:services
npm run build:desktop
npm run build:web
cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml
```

Run the live end-to-end integration suite (spawns all 5 microservices + local engine and verifies gateway health, 2-step PIN registration, plan upgrade, desktop pairing, HWID registration, cross-service AI quota deduction, and admin overview aggregation):

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\verify-e2e.ps1
```

If a stack is already running, add `-PortOffset 10000` to test beside it.

### Continuous integration

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every push to any branch:

| Job | What it proves |
| :--- | :--- |
| Node services | Contracts and services build, unit tests pass, no high-severity advisories |
| Python | AI gateway and local engine tests pass |
| Web build | The Next.js production build succeeds |
| Desktop and end-to-end | `verify-e2e.ps1` passes, the desktop UI builds and the Rust shell compiles |
| Containers | The Compose stack starts in production mode, is healthy through the gateway, exposes no internal port, runs as non-root and has no fixable critical vulnerability |

`CI passed` succeeds only when every job does, so it is the one check to require in branch protection.

---

## Production Deployment Checklist

1. Generate `JWT_SECRET`, `INTERNAL_SERVICE_SECRET` and `POSTGRES_PASSWORD`, and set `ADMIN_EMAIL` / `ADMIN_PASSWORD`, `CORS_ORIGINS` and `TRUST_PROXY` in `.env`. Services refuse to start with missing or published secrets.
2. Set `NODE_ENV=production` so `dev_pin` is omitted from registration and password recovery responses and wire an SMTP/transactional email provider for OTP delivery.
3. Terminate TLS (HTTPS) at your edge proxy / load balancer (Cloudflare, Nginx, or Caddy) in front of `api-gateway` (`:8080`) and `web` (`:3000`).
4. Configure `GEMINI_API_KEY` / `OPENAI_API_KEY` and `VBEE_API_TOKEN` for live script generation and TTS synthesis.
5. Sign Tauri v2 desktop release binaries with a minisign keypair and publish artifacts + SHA-256 checksums via `/api/v1/admin/releases`.

### Seeded Development Accounts

Only with `NODE_ENV=development` and an empty store:
- **User**: `demo@erlangshen.app` / `Demo@123456`
- **Admin**: `admin@erlangshen.app` / `Admin@123456`

---

## Roadmap

What comes next, in what order and where it stops: [docs/devops-plan.md](docs/devops-plan.md) (Vietnamese).

---

## License

Copyright © 2026 **Erlang Shen**. All rights reserved.
