# Erlang Shen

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
        Auth["auth-service (:8081)\nJWT · Google Sign-In · Sessions · Desktop Flow"]
        License["license-service (:8082)\nPlans · HWID Devices · AI Quota"]
        Catalog["catalog-service (:8083)\nSystem Config · Releases · Feedback"]
        AI["ai-gateway-service (:8084)\nLLM Scripting · Vbee / Edge-TTS"]
    end

    subgraph Storage["Data"]
        PG[("PostgreSQL 16\nauth_db · license_db · catalog_db\none login per service")]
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
    License --> PG
    Catalog --> PG
    AI -->|"Quota charge / refund"| License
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
│   ├── auth-service/            # Identity, Google sign-in, sessions & desktop pairing
│   ├── license-service/         # Subscription tiers (Plus/Pro/Ultra), HWID workstation licensing & AI quota
│   ├── catalog-service/         # Public system metadata, release artifacts, locale detection & feedback
│   └── ai-gateway-service/      # Python FastAPI gateway for LLM script generation & Vbee/Edge-TTS synthesis
├── packages/
│   └── contracts/               # Shared TypeScript contracts, auth helpers and the PostgreSQL client (/db)
├── infra/
│   └── postgres/init.sql        # One schema and one login per microservice
├── scripts/
│   ├── start-backend.ps1        # Launch all microservices + local engine in one command (Windows)
│   ├── make-desktop-icons.mjs  # Makes the desktop icon files again from their two SVG sources
│   ├── land.ps1                # Lands a branch on main once CI has passed, one branch at a time
│   ├── verify-e2e.ps1           # End-to-end live integration test suite across all 6 backend processes
│   └── verify_persistence.py    # Checks that data on the Compose stack survives new containers
└── docker-compose.yml           # Full container stack (PostgreSQL, 5 microservices)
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
- **Docker & Docker Compose** (recommended for containerized microservices with PostgreSQL)
- **FFmpeg & ffprobe** on `PATH` (optional for dev, required for local scene detection and MP4 timeline export; e.g. `winget install Gyan.FFmpeg`)

---

## Configuration

Copy `.env.example` to `.env` and fill in every password and secret that is empty; Docker Compose refuses to start without them:

```bash
cp .env.example .env
```

Key environment variables:

| Variable | Description |
| :--- | :--- |
| `NODE_ENV` | Anything other than `development` / `test` is treated as production, including unset. Development mode seeds public accounts and answers script requests without an AI key with a free placeholder labelled `offline-mock`. |
| `JWT_SECRET` | **Required in production** (min 32 characters, not the dev default). Verified by every Node service. |
| `INTERNAL_SERVICE_SECRET` | **Required in production** (same rules). Authenticates `/internal/*` routes and the user id the gateway passes to `ai-gateway-service`. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | First admin, created on an empty store outside development. Without a password, this admin signs in with the Google account of that address. |
| `CORS_ORIGINS` | Comma-separated browser origins allowed by the gateway. Defaults to the local web and desktop apps. |
| `TRUST_PROXY` | Set to `true` behind a reverse proxy that appends `X-Forwarded-For`; otherwise all clients share one rate limit. |
| `HOST` | Interface a Node service listens on (default `127.0.0.1`). |
| `ERLANGSHEN_ENGINE_TOKEN` | Optional override for the local engine token (see below). |
| `POSTGRES_PASSWORD`, `AUTH_DB_PASSWORD`, `LICENSE_DB_PASSWORD`, `CATALOG_DB_PASSWORD` | **Required by Docker Compose.** The database owner and the login of each service, which can only reach its own schema. |
| `DATABASE_URL` | PostgreSQL connection string of a service. **Required outside development.** Without it, development uses an embedded PostgreSQL (PGlite). |
| `DEV_DATA_DIR` | Folder where the embedded PostgreSQL keeps its data; in memory when unset. |
| `GOOGLE_CLIENT_ID` | OAuth client id for Google sign-in, see [below](#google-sign-in). While it is empty, only the first admin and the dev accounts can sign in. |
| `VIETQR_ACCOUNT_NO`, `VIETQR_BANK_BIN`, `VIETQR_BANK_NAME`, `VIETQR_ACCOUNT_NAME` | Bank account shown at checkout. Outside development, checkout answers 503 while the account number is empty. |
| `GATEWAY_PORT` / `POSTGRES_PORT` | Host ports used by Compose (default `8080` / `15432`). |
| `NEXT_PUBLIC_API_URL` | Public URL of `api-gateway` (default: `http://localhost:8080/api/v1`). |
| `GEMINI_API_KEY` / `DEEPSEEK_API_KEY` / `OPENAI_API_KEY` | LLM provider keys for `ai-gateway-service`. Those that are set are tried in this order until one delivers, unless the user picks a model in the desktop app (`GET /ai/models` lists them). Outside development, script generation answers 503 without one. A failed request is refunded. `GEMINI_API_KEY` takes several keys, separated by commas: when one is refused, out of credit or over its quota, the next one is used. |
| `THIRD_PARTY_BASE_URL` / `THIRD_PARTY_API_KEY` / `THIRD_PARTY_MODELS` | Optional third-party server with the chat API of OpenAI. Used only when the user picks one of its models, or when no other AI key is set, because it can cost a lot per script. All three are needed, and the address must be https. The dialogue goes through that server. |
| `GEMINI_MODEL` / `DEEPSEEK_MODEL` / `OPENAI_MODEL` | Override the default models (`gemini-3.8-flash`, `deepseek-flash`, `gpt-4o-mini`). |
| `VBEE_APP_ID` / `VBEE_API_TOKEN` | Optional Vbee TTS credentials (paid). Without both, Vbee voices are hidden in the desktop app and marked "coming soon" on the pricing page. Edge-TTS voices need no key. |
| `WHISPER_MODEL` | Speech recognition model of the local engine (default `small`, about 500 MB, downloaded on first use). `base` is faster, `medium` more accurate. |

### Google sign-in

People sign in, and sign up, with Google. The browser gets an ID token from Google's button and `auth-service` checks its signature, audience, issuer and expiry against Google's public keys, so no client secret is involved.

1. In the [Google Cloud console](https://console.cloud.google.com/apis/credentials), configure the consent screen, then create an **OAuth client ID** of type **Web application**.
2. Under **Authorized JavaScript origins** add `http://localhost` and `http://localhost:3000`, plus the public address of the web app when it is deployed.
3. Put the client id in `.env` as `GOOGLE_CLIENT_ID` and restart the backend.

### How a script is made

The desktop app runs these steps; the first three happen on the user's computer and the film is never uploaded.

1. FFmpeg cuts the film into scenes.
2. The local engine writes down the dialogue with [faster-whisper](https://github.com/SYSTRAN/faster-whisper), or reads an `.srt` / `.vtt` file.
3. The desktop app matches each line of dialogue to its scene.
4. `ai-gateway-service` sends the scene times, notes and dialogue (text only) to Gemini, DeepSeek or OpenAI, which chooses the scenes that fit the target duration and narrates them. A script costs 5 to 30 credits.
5. The timeline keeps the chosen scenes. The voiceover is recorded per scene, and the export plays each recording when its scene starts. A script with a different number of paragraphs than selected scenes is read in one go from the start instead.

The model does not see the picture. For a film with little dialogue, write a short note on each scene.

### Plans and admin switches

- `license-service` decides what a plan includes. The server enforces AI credits and Vbee voices. YouTube download, MP4 export, resolution, hardware encoding, scene reordering and the number of projects are checked by the desktop app, because that work happens on the user's own computer.
- An admin can turn maintenance, new sign-ups, desktop sign-in and feedback on or off in the admin console; `api-gateway` enforces it.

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

**Option A — Docker Compose (production mode with PostgreSQL):**

```bash
docker compose up -d --build --wait
python scripts/verify_persistence.py   # optional, needs ADMIN_EMAIL and ADMIN_PASSWORD
```

`infra/postgres/init.sql` only runs on an empty volume, so a `pgdata` volume created by an earlier version has to be recreated first.

**Option B — Local Host (Windows PowerShell):**

```powershell
.\scripts\start-backend.ps1
```

This runs in development mode and keeps its data in `.data/postgres`. Keys are read from `.env` when it exists.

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
- **Claude-Style Desktop Director Studio**: Light, chat-first layout with its own title bar (back / forward, session menu, share as `.esproj`, session contents, Studio toggle, window controls), a collapsible, resizable sidebar with search (`Ctrl+K`), new sessions (`Ctrl+N`), zoom (`Ctrl +`, `Ctrl -`, `Ctrl 0`) and chats grouped by project (pin, mark as unread, rename, move, archive, delete), an account menu (settings, AI usage, Vietnamese / English interface, help, feedback, plans), a composer that picks the project, the AI model and its thinking effort (from the models the server has a key for; `Ctrl+Shift+I`) and the tone, language and length of the script and shows the local engine status, and a split-view Studio (scenes, script, voice, timeline and FFmpeg export). The start screen greets the user by time of day, season and Vietnamese holiday, and by the weather once they pick a city (from Open-Meteo, off by default), after one of six pixel-art spears picked in the settings, in front of animated pixel-art scenery for the season or holiday.

---

## Verification & Testing

Run unit tests across all TypeScript and Python services:

```bash
# TypeScript microservices and desktop logic (Vitest)
npm run test:services
npm run test --workspace=@erlangshen/desktop

# Python services (Pytest)
(cd services/ai-gateway-service && python -m pytest)
(cd apps/local-engine && python -m pytest)
```

The Node suites run their SQL on an embedded PostgreSQL, so they need no database. The local engine cuts and mixes real test films; those tests are skipped when FFmpeg is missing.

Run production builds and the Rust tests:

```bash
npm run build:contracts
npm run build:services
npm run build:desktop
npm run build:web
cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml
```

Run the live end-to-end integration suite (spawns all 5 microservices + local engine and verifies gateway health, sign-in, plan upgrade, desktop pairing, HWID registration, plan and quota checks, admin overview and switches):

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\verify-e2e.ps1
```

If a stack is already running, add `-PortOffset 10000` to test beside it.

### Continuous integration

[`.gitlab-ci.yml`](.gitlab-ci.yml) runs on GitLab for every push to a branch other than `main`. `main` only ever fast-forwards to a commit that has already passed, so it is not run a second time. Each job runs only when the branch changes files it depends on, which keeps the runner free:

| Job | What it proves |
| :--- | :--- |
| Node services | Contracts and services build, unit tests pass, no high-severity advisories |
| Python | AI gateway and local engine tests pass |
| Web build | The Next.js production build succeeds |
| Desktop UI | The desktop unit tests pass and its interface builds |
| Desktop shell (Windows) | The Rust shell compiles on Windows, the platform the app ships for |
| End-to-end | `verify-e2e.ps1` passes against all services and the local engine |
| Containers | The Compose stack starts in production mode, is healthy through the gateway, keeps accounts when every container is recreated, exposes no internal port, runs as non-root and has no fixable critical vulnerability |

`CI passed` runs last, and only when every job the change needs has succeeded. [`scripts/land.ps1`](scripts/land.ps1) then fast-forwards `main` to that exact commit. Branches queue for it, so each one is tested together with everything that landed before it. The container checks live in [`scripts/verify-containers.sh`](scripts/verify-containers.sh).

Jobs run on a self-hosted GitLab Runner on a Windows machine: Linux jobs in Docker, the Rust check directly in PowerShell. To set one up, install Docker Desktop, Rust and [`glab`](https://gitlab.com/gitlab-org/cli), sign in with `glab auth login`, then run:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup-gitlab-runner.ps1
```

The script registers the runner for this project only, turns off GitLab's shared runners for it and starts the runner whenever you sign in to Windows. Jobs wait while that machine or Docker Desktop is off.

---

## Production Deployment Checklist

1. Generate `JWT_SECRET`, `INTERNAL_SERVICE_SECRET` and the four database passwords, and set `ADMIN_EMAIL` / `ADMIN_PASSWORD`, `CORS_ORIGINS` and `TRUST_PROXY` in `.env`. Services refuse to start with missing or published secrets.
2. Set `NODE_ENV=production` so the public dev accounts are refused, and set `GOOGLE_CLIENT_ID` with the public web address as an authorized origin.
3. Terminate TLS (HTTPS) at your edge proxy / load balancer (Cloudflare, Nginx, or Caddy) in front of `api-gateway` (`:8080`) and `web` (`:3000`).
4. Configure `GEMINI_API_KEY`, `DEEPSEEK_API_KEY` or `OPENAI_API_KEY` for script generation, and `VIETQR_*` to accept payments.
5. Sign Tauri v2 desktop release binaries with a minisign keypair and publish artifacts + SHA-256 checksums via `/api/v1/admin/releases`.

### Seeded Development Accounts

Only with `NODE_ENV=development` and an empty store:
- **User**: `demo@erlangshen.app` / `Demo@123456`
- **Admin**: `admin@erlangshen.app` / `Admin@123456`

---

## License

Copyright © 2026 **Erlang Shen**. All rights reserved.
