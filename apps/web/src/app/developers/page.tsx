"use client";

import { EditorialHeader } from "@/components/EditorialHeader";
import { useLang } from "@/lib/i18n";

const ENDPOINTS = [
  { method: "POST", path: "/api/v1/auth/google", service: "auth-service", desc: "Sign in with a Google ID token" },
  { method: "POST", path: "/api/v1/auth/desktop/flow", service: "auth-service", desc: "Create desktop pairing flow with HWID" },
  { method: "GET", path: "/api/v1/auth/entitlements", service: "license-service", desc: "Fetch plan features, quota & seat limits" },
  { method: "GET", path: "/api/v1/auth/entitlements/usage", service: "license-service", desc: "List the latest AI credit charges & refunds" },
  { method: "POST", path: "/api/v1/auth/checkout/orders", service: "license-service", desc: "Create VietQR payment order (ES* transfer code)" },
  { method: "POST", path: "/api/v1/auth/checkout/orders/:id/confirm", service: "license-service", desc: "Confirm order (sandbox dev / admin / internal secret)" },
  { method: "POST", path: "/api/v1/ai/script/generate", service: "ai-gateway-service", desc: "Generate narration script (Gemini / DeepSeek / OpenAI)" },
  { method: "POST", path: "/api/v1/ai/voice/synthesize", service: "ai-gateway-service", desc: "Synthesize speech (Vbee / Edge-TTS)" },
  { method: "GET", path: "/api/v1/ai/presets", service: "ai-gateway-service", desc: "List curated narrative & pacing presets" },
  { method: "GET", path: "/api/v1/public/roadmap", service: "catalog-service", desc: "Fetch public roadmap items and votes" },
  { method: "POST", path: "/api/v1/public/contact", service: "catalog-service", desc: "Submit contact or support ticket" },
  { method: "POST", path: "http://127.0.0.1:18920/projects/ingest/youtube", service: "local-engine", desc: "Probe/download YouTube URL & chapters (yt-dlp)" },
  { method: "POST", path: "http://127.0.0.1:18920/projects/:id/export", service: "local-engine", desc: "Render MP4 (supports async_job + audio ducking)" },
  { method: "GET", path: "http://127.0.0.1:18920/jobs/:id/stream", service: "local-engine", desc: "SSE live FFmpeg progress percentage stream" },
  { method: "POST", path: "http://127.0.0.1:18920/esproj", service: "local-engine", desc: "Save deterministic .esproj manifest with SHA-256" },
];

export default function DevelopersPage() {
  const { t } = useLang();
  return (
    <div className="mx-auto max-w-6xl px-6 pb-24 pt-28">
      <EditorialHeader
        eyebrow={t("NHÀ PHÁT TRIỂN // API & LOCAL ENGINE", "DEVELOPERS // API & LOCAL ENGINE")}
        title={t("Nền tảng Nhà phát triển", "Developer Platform")}
        description={t(
          "Tài liệu kiến trúc thực tế của Erlang Shen: Node.js/Hono microservices, Python FastAPI AI Gateway & Local Engine, Tauri v2 Rust desktop shell, PostgreSQL.",
          "Real architecture reference for Erlang Shen: Node.js/Hono microservices, Python FastAPI AI Gateway & Local Engine, Tauri v2 Rust shell, PostgreSQL.",
        )}
        meta="API v1 · ENGINE v0.1.0"
      />

      {/* Stack Matrix */}
      <section className="mt-12 grid gap-4 md:grid-cols-4">
        {[
          { k: "Control Plane", v: "Node.js · Hono · TS", sub: ":8080–8083 · JWT + HWID" },
          { k: "AI Gateway", v: "Python · FastAPI", sub: ":8084 · Gemini / DeepSeek / OpenAI / Vbee / Edge-TTS" },
          { k: "Local Engine", v: "Python · FFmpeg · yt-dlp", sub: "127.0.0.1:18920 · SSE Export" },
          { k: "Desktop Shell", v: "Tauri v2 (Rust + React)", sub: "Native dialogs + .esproj persistence" },
        ].map((item) => (
          <div key={item.k} className="border border-white/20 bg-[#050505] p-5">
            <div className="font-mono-tech text-[10px] uppercase text-[#10b981]">{item.k}</div>
            <div className="mt-2 font-eurostile text-sm font-bold uppercase text-white">{item.v}</div>
            <div className="mt-1 font-mono-tech text-[10.5px] text-white/50">{item.sub}</div>
          </div>
        ))}
      </section>

      {/* Endpoint Reference */}
      <section className="mt-14">
        <h2 className="mb-5 font-eurostile-extended text-xl font-bold uppercase text-white">
          REST &amp; SSE Endpoints
        </h2>
        <div className="overflow-x-auto border border-white/20">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/20 bg-white/[0.04] font-eurostile uppercase tracking-[0.14em]">
                <th className="p-3.5">Method</th>
                <th className="p-3.5">Path</th>
                <th className="p-3.5">Service</th>
                <th className="p-3.5">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10 font-mono-tech text-[11px]">
              {ENDPOINTS.map((ep) => (
                <tr key={`${ep.method}-${ep.path}`} className="hover:bg-white/[0.02]">
                  <td className="p-3.5 text-[#10b981]">{ep.method}</td>
                  <td className="p-3.5 text-white">{ep.path}</td>
                  <td className="p-3.5 text-white/55">{ep.service}</td>
                  <td className="p-3.5 font-grotesk text-xs text-white/75">{ep.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* .esproj Schema */}
      <section className="mt-14 grid gap-6 lg:grid-cols-2">
        <div className="border border-white/20 bg-[#050505] p-6">
          <div className="font-mono-tech text-[10px] uppercase tracking-[0.22em] text-[#10b981]">
            DETERMINISTIC MANIFEST
          </div>
          <h3 className="mt-2 font-eurostile text-lg font-bold uppercase text-white">.esproj Schema v1.0.0</h3>
          <pre className="mt-4 overflow-x-auto border border-white/15 bg-black p-4 font-mono-tech text-[11px] leading-relaxed text-white/80">{`{
  "schema_version": "1.0.0",
  "id": "prj_01",
  "title": "Black Myth: Erlang Cut",
  "video_path": "D:/Footage/erlang_raw.mp4",
  "scenes": [{ "index": 1, "start_ms": 0, "end_ms": 11500, "selected": true }],
  "voice": { "provider": "vbee", "voice_id": "hn_male_...", "speed": 1.0 },
  "export_settings": { "resolution": "1080p", "audio_ducking": true, "narration_volume": 1.0 }
}`}</pre>
        </div>

        <div className="border border-white/20 bg-[#050505] p-6">
          <div className="font-mono-tech text-[10px] uppercase tracking-[0.22em] text-[#10b981]">
            QUICKSTART // LOCAL RUN
          </div>
          <h3 className="mt-2 font-eurostile text-lg font-bold uppercase text-white">Curl Smoke Test</h3>
          <pre className="mt-4 overflow-x-auto border border-white/15 bg-black p-4 font-mono-tech text-[11px] leading-relaxed text-white/80">{`# Check local engine & detected GPU encoders
curl http://127.0.0.1:18920/health

# Generate narration script via API Gateway (access token from /auth/login)
curl -X POST http://localhost:8080/api/v1/ai/script/generate \\
  -H "Authorization: Bearer <access_token>" -H "Content-Type: application/json" \\
  -d '{"project_title":"Demo Cut","language":"vi","scenes":[{"index":1,"start_ms":0,"end_ms":8000,"summary":"Opening"}]}'

# Stream FFmpeg export progress
curl -N -H "x-engine-token: <token>" http://127.0.0.1:18920/jobs/<job_id>/stream`}</pre>
        </div>
      </section>
    </div>
  );
}
