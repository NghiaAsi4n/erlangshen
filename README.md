# Erlang Shen

**Local-first AI video creation.** Erlang Shen turns a film into a narrated short: it finds the scenes, writes the
script, records the voiceover and exports the video. The footage never leaves the user's computer; only text is sent
to the AI provider.

[Architecture](docs/architecture.md) · [Configuration](docs/configuration.md) · [Development](docs/development.md) · [Deployment](docs/deployment.md)

## Features

- **Scene detection and export on the device.** FFmpeg cuts the film and renders the MP4 locally.
- **Speech recognition on the device.** faster-whisper transcribes the dialogue, or an `.srt` / `.vtt` file is used.
- **AI script writing.** Gemini, DeepSeek or OpenAI picks the scenes that fit the target length and narrates them.
- **Voiceover per scene.** Each recording starts with its scene. Edge-TTS works without a key; Vbee is optional.
- **Accounts, plans and licensing.** Google sign-in, subscription plans, device licences and a monthly AI credit quota.
- **Web portal and admin console.** Users manage devices, sessions, orders and credits; admins run the platform.

## Architecture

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

Every client request enters through `api-gateway`, which verifies the token and applies the rate limits. Each Node
service that stores data owns one PostgreSQL schema and cannot read the others. See [Architecture](docs/architecture.md).

## Quick start

You need **Node.js 22.12+**, **Python 3.12+** and, for scene detection and export, **FFmpeg** on `PATH`.
The desktop app also needs [Rust and the Tauri v2 build tools](docs/development.md#prerequisites).

```powershell
npm ci
npm run build:contracts
npm run build:services
pip install -r services/ai-gateway-service/requirements.txt -r apps/local-engine/requirements.txt

.\scripts\start-backend.ps1   # gateway, services and local engine in development mode
npm run dev:web               # http://localhost:3000
npm run dev:desktop           # desktop app
```

Development mode needs no database, secrets or AI key: data goes to an embedded PostgreSQL, and scripts are a free
placeholder labelled `offline-mock`. To get real ones, copy `.env.example` to `.env` and set `GEMINI_API_KEY`.

Two public accounts exist in development only:

| Role | Email | Password |
| :--- | :--- | :--- |
| User | `demo@erlangshen.app` | `Demo@123456` |
| Admin | `admin@erlangshen.app` | `Admin@123456` |

To run the services in containers with PostgreSQL instead, follow [Deployment](docs/deployment.md).

## Repository layout

| Path | Contents | Stack | Port |
| :--- | :--- | :--- | :---: |
| [`apps/web`](apps/web) | Website, user portal and admin console | Next.js 15, React 19 | 3000 |
| [`apps/desktop`](apps/desktop) | Desktop studio | Tauri v2, Rust, React 19 | 1420 (dev) |
| [`apps/local-engine`](apps/local-engine) | Scenes, transcription and export on the user's computer | Python, FastAPI, FFmpeg | 18920 |
| [`services/api-gateway`](services/api-gateway) | Routing, token checks, rate limits, CORS | Node.js, Hono | 8080 |
| [`services/auth-service`](services/auth-service) | Accounts, Google sign-in, sessions, desktop pairing | Node.js, Hono | 8081 |
| [`services/license-service`](services/license-service) | Plans, orders, device licences, AI credits | Node.js, Hono | 8082 |
| [`services/catalog-service`](services/catalog-service) | System settings, releases, feedback | Node.js, Hono | 8083 |
| [`services/ai-gateway-service`](services/ai-gateway-service) | Script writing and voice synthesis | Python, FastAPI | 8084 |
| [`packages/contracts`](packages/contracts) | Shared types, auth helpers and PostgreSQL client | TypeScript | – |
| [`infra`](infra) | Database roles and schemas | SQL | – |
| [`scripts`](scripts) | Start, verify and release tooling | PowerShell, Bash, Python | – |

Every service and the local engine answer `GET /health`.

## Quality

A commit reaches `main` only after its GitLab pipeline has passed: unit tests, production builds, an end-to-end run
across all services, and a check of the container stack for persistence, exposed ports, non-root users and fixable
critical vulnerabilities. See [Continuous integration](docs/development.md#continuous-integration).

## Contributing

Work happens on branches and lands through [`scripts/land.ps1`](scripts/land.ps1). The rules for people and coding
agents are in [AGENTS.md](AGENTS.md).

## License

Copyright © 2026 Erlang Shen. All rights reserved.
