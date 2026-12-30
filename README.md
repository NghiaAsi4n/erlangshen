# Erlang Shen — Local-First AI Film & Video Creation Platform

Trọn bộ hệ thống **Erlang Shen** theo kiến trúc **Microservices + Next.js Web + Tauri v2 Desktop + Local Python/FFmpeg Engine**.

## Cấu trúc Monorepo

- `packages/contracts/` — Shared TypeScript types, gói cước (`plus` / `pro` / `ultra`), storage keys (`erlangshen_*`).
- `services/api-gateway/` — API Gateway cổng `8080`, định tuyến `/api/v1/*`, xác thực JWT, CORS và tổng hợp Admin Overview.
- `services/auth-service/` — Cổng `8081`: JWT, đăng ký 2 bước PIN, quên mật khẩu, đổi email 5 bước, sessions, Desktop Auth Pairing (`?desktop_flow=`).
- `services/license-service/` — Cổng `8082`: Subscription, thiết bị cấp phép theo HWID, ban/unban HWID, AI quota & telemetry.
- `services/catalog-service/` — Cổng `8083`: `/public/system`, `/public/releases`, `/locale/detect`, `/feedback`, Admin releases.
- `services/ai-gateway-service/` — Cổng `8084` (Python FastAPI): AI Script Generation & TTS Voiceover (Vbee / Edge-TTS / OpenAI).
- `apps/web/` — Cổng `3000`: Next.js App Router + Turbopack + Tailwind CSS v4 + Three.js WebGL + GSAP + Motion.
- `apps/desktop/` — Tauri v2 (Rust `src-tauri/` + React + Tailwind v4): Desktop Studio 5 bước, HWID native, Local Engine monitor.
- `apps/local-engine/` — Cổng `18920` (Python FastAPI): Local video ingestion, scene breakdown, FFmpeg timeline export.

## Chạy nhanh (Development)

```powershell
# 1. Cài dependencies
npm install
npm run build:contracts

# 2. Chạy Microservices (Docker Compose hoặc chạy từng service)
docker compose up -d
# Hoặc chạy local không cần Docker:
# npm run dev:auth
# npm run dev:license
# npm run dev:catalog
# npm run dev:gateway

# 3. Chạy Web App (http://localhost:3000)
npm run dev:web

# 4. Chạy Desktop App (Tauri v2)
npm run dev:desktop

# 5. Chạy Local Media Engine (http://127.0.0.1:18920)
cd apps/local-engine
uvicorn app.main:app --host 127.0.0.1 --port 18920
```

Tài khoản mẫu seed sẵn trong `auth-service`:
- User: `demo@erlangshen.app` / `Demo@123456`
- Admin: `admin@erlangshen.app` / `Admin@123456`
