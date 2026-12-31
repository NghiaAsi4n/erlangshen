import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { Hono } from "hono";
import { z } from "zod";
import {
  BRAND_NAME,
  type ContactMessage,
  type FeedbackItem,
  type PublicSystemInfo,
  type ReleaseItem,
  type RoadmapItem,
} from "@erlangshen/contracts";

const JWT_SECRET = process.env.JWT_SECRET ?? "erlang_shen_super_secret_change_in_prod_2026";

function extractAuth(c: { req: { header: (k: string) => string | undefined } }) {
  const gwUserId = c.req.header("x-user-id");
  const gwRole = c.req.header("x-user-role") as "user" | "admin" | undefined;
  if (gwUserId) return { userId: gwUserId, role: gwRole ?? "user" };
  const auth = c.req.header("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return null;
  try {
    const p = jwt.verify(token, JWT_SECRET) as { sub: string; role?: "user" | "admin" };
    return { userId: p.sub, role: p.role ?? "user" };
  } catch {
    return null;
  }
}

export class CatalogStore {
  releases = new Map<string, ReleaseItem>();
  feedbacks = new Map<string, FeedbackItem>();
  contacts = new Map<string, ContactMessage>();
  roadmap = new Map<string, RoadmapItem>();
  systemConfig: Omit<PublicSystemInfo, "latest_release" | "server_time">;

  constructor() {
    const now = new Date().toISOString();
    const initialRoadmap: RoadmapItem[] = [
      {
        id: "rm_01",
        code: "RM-01",
        quarter: "Q1 2027",
        title: "Multi-Track Timeline & Audio Ducking",
        summary: "Synchronize video cuts, original soundtrack, Vbee narration, and SFX across parallel tracks with automatic ducking.",
        status: "in_progress",
        progress_pct: 68,
        votes: 142,
        tags: ["Timeline", "FFmpeg", "Audio"],
      },
      {
        id: "rm_02",
        code: "RM-02",
        quarter: "Q1 2027",
        title: "4K 60fps Hardware Export (NVENC / VideoToolbox)",
        summary: "GPU-accelerated H.264/H.265 local rendering with automatic CPU fallback and real-time SSE progress streaming.",
        status: "in_progress",
        progress_pct: 55,
        votes: 128,
        tags: ["GPU", "Export", "Desktop"],
      },
      {
        id: "rm_03",
        code: "RM-03",
        quarter: "Q2 2027",
        title: "Local WhisperX Word-Level Alignment",
        summary: "On-device speech indexing with speaker diarization and frame-accurate subtitle burn-in (.srt / .ass).",
        status: "planned",
        progress_pct: 32,
        votes: 96,
        tags: ["ASR", "Local-First", "Subtitles"],
      },
      {
        id: "rm_04",
        code: "RM-04",
        quarter: "Q2 2027",
        title: "Linux Desktop Builds (.deb & AppImage)",
        summary: "Signed Ubuntu 22.04+ and Arch Linux builds with VA-API acceleration and auto-update support.",
        status: "planned",
        progress_pct: 24,
        votes: 84,
        tags: ["Linux", "Tauri v2"],
      },
      {
        id: "rm_05",
        code: "RM-05",
        quarter: "Q3 2027",
        title: "Live YouTube Chapter & Transcript Sync",
        summary: "Pull YouTube chapters and captions directly into .esproj timelines to accelerate long-form recaps.",
        status: "planned",
        progress_pct: 18,
        votes: 73,
        tags: ["YouTube", "Ingest"],
      },
      {
        id: "rm_06",
        code: "RM-06",
        quarter: "2027+",
        title: "Collaborative Team Studio Workspaces",
        summary: "Encrypted metadata sync of .esproj manifests, comments, and shared brand presets across Ultra team seats.",
        status: "planned",
        progress_pct: 10,
        votes: 61,
        tags: ["Teams", "Sync"],
      },
    ];
    for (const r of initialRoadmap) {
      this.roadmap.set(r.id, r);
    }
    const initialRelease: ReleaseItem = {
      id: "rel_erlangshen_010",
      version: "v0.1.0",
      channel: "stable",
      title: "Erlang Shen Studio 0.1.0",
      summary: "Initial local-first AI film & video creation studio release",
      release_notes:
        "Erlang Shen Studio 0.1.0\n- Local-first video ingestion, scene breakdown & FFmpeg timeline export\n- Browser-based Desktop Auth pairing (?desktop_flow=)\n- Built-in Tauri v2 updater with minisign verification\n- Local ASR speech indexing & Vbee/Edge-TTS narration",
      force_update: false,
      is_latest: true,
      is_published: true,
      artifacts: [
        {
          platform: "windows",
          arch: "x64",
          filename: "erlang-shen-studio_0.1.0_x64-setup.exe",
          download_url: "/downloads/v0.1.0/erlang-shen-studio_0.1.0_x64-setup.exe",
          sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
          size_label: "28.4 MB",
          verify_cmd: "certutil -hashfile erlang-shen-studio_0.1.0_x64-setup.exe SHA256",
        },
        {
          platform: "macos",
          arch: "arm64",
          filename: "ErlangShen_0.1.0_aarch64.dmg",
          download_url: "/downloads/v0.1.0/ErlangShen_0.1.0_aarch64.dmg",
          sha256: "8f434346648f6b96df89dda901c5176b10a6d83961dd3c1ac88b59b2dc327aa4",
          size_label: "39.2 MB",
          verify_cmd: "shasum -a 256 ErlangShen_0.1.0_aarch64.dmg",
        },
      ],
      released_at: now,
      updated_at: now,
      updated_by: "ci-release",
    };
    this.releases.set(initialRelease.id, initialRelease);
    this.systemConfig = {
      site_name: BRAND_NAME,
      support_email: "support@erlangshen.app",
      registrations_enabled: true,
      desktop_login_enabled: true,
      maintenance_mode: false,
      min_desktop_version: "0.1.0",
      default_ai_model: "gemini-4-hydrogen",
      announcement: {
        enabled: true,
        variant: "info",
        text_en: "Erlang Shen Desktop Studio v0.1.0 is now available.",
        text_vi: "Erlang Shen Desktop Studio v0.1.0 đã sẵn sàng tải xuống.",
        link_url: "/download",
      },
      feature_flags: {
        cli_access: true,
        local_asr_models: true,
        paddle_checkout: true,
        public_feedback: true,
      },
    };
  }
}

export function createCatalogApp(store = new CatalogStore()) {
  const app = new Hono();

  app.get("/health", (c) =>
    c.json({
      service: "catalog-service",
      status: "ok",
      releases: store.releases.size,
      feedbacks: store.feedbacks.size,
      contacts: store.contacts.size,
      roadmap: store.roadmap.size,
    }),
  );

  app.get("/locale/detect", (c) => {
    const accept = (c.req.header("accept-language") ?? "").toLowerCase();
    const lang = accept.includes("vi") ? "vi" : "en";
    return c.json({ language: lang, source: "accept_language", theme: "dark" });
  });

  app.get("/public/system", (c) => {
    const latest = Array.from(store.releases.values()).find((r) => r.is_latest && r.is_published) ?? null;
    const payload: PublicSystemInfo = {
      ...store.systemConfig,
      latest_release: latest,
      server_time: new Date().toISOString(),
    };
    return c.json(payload);
  });

  app.get("/public/releases", (c) => {
    const items = Array.from(store.releases.values())
      .filter((r) => r.is_published)
      .sort((a, b) => Date.parse(b.released_at) - Date.parse(a.released_at));
    return c.json({ items });
  });

  // Roadmap
  app.get("/public/roadmap", (c) => {
    const items = Array.from(store.roadmap.values());
    return c.json({ items });
  });

  app.post("/public/roadmap/:id/vote", (c) => {
    const item = store.roadmap.get(c.req.param("id"));
    if (!item) return c.json({ error: "Roadmap item not found", code: "NOT_FOUND" }, 404);
    item.votes += 1;
    return c.json({ item });
  });

  // Contact & Support Tickets
  app.post("/public/contact", async (c) => {
    const auth = extractAuth(c);
    const body = z
      .object({
        name: z.string().min(1).max(120),
        email: z.string().email(),
        subject: z.string().min(3).max(160),
        message: z.string().min(5).max(5000),
        source: z.enum(["contact", "support"]).default("contact"),
      })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid contact payload", code: "INVALID_INPUT" }, 400);
    const now = new Date().toISOString();
    const item: ContactMessage = {
      id: `cnt_${crypto.randomBytes(6).toString("hex")}`,
      user_id: auth?.userId ?? null,
      name: body.data.name,
      email: body.data.email,
      subject: body.data.subject,
      message: body.data.message,
      source: body.data.source,
      status: "open",
      created_at: now,
      updated_at: now,
    };
    store.contacts.set(item.id, item);
    return c.json({ contact: item }, 201);
  });

  // Feedback (extended bug report / feature proposal)
  app.post("/feedback", async (c) => {
    const auth = extractAuth(c);
    const body = z
      .object({
        email: z.string().email().optional().or(z.literal("")),
        category: z.enum(["bug", "feature", "general"]).default("general"),
        scope: z.enum(["web", "desktop", "ai", "billing", "other"]).optional(),
        severity: z.enum(["low", "medium", "high"]).optional(),
        subject: z.string().min(3).max(160),
        message: z.string().min(5).max(4000),
        attachment_name: z.string().max(180).optional(),
        attachment_data_url: z.string().max(3_000_000).optional(),
      })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid feedback payload", code: "INVALID_INPUT" }, 400);
    const now = new Date().toISOString();
    const item: FeedbackItem = {
      id: `fb_${crypto.randomBytes(6).toString("hex")}`,
      user_id: auth?.userId ?? null,
      email: body.data.email ? body.data.email : null,
      category: body.data.category,
      scope: body.data.scope ?? "web",
      severity: body.data.severity ?? "medium",
      subject: body.data.subject,
      message: body.data.message,
      attachment_name: body.data.attachment_name ?? null,
      attachment_data_url: body.data.attachment_data_url ?? null,
      status: "open",
      created_at: now,
      updated_at: now,
    };
    store.feedbacks.set(item.id, item);
    return c.json({ feedback: item }, 201);
  });

  app.get("/feedback/mine", (c) => {
    const auth = extractAuth(c);
    if (!auth) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const items = Array.from(store.feedbacks.values()).filter((f) => f.user_id === auth.userId);
    return c.json({ items });
  });

  // Admin
  function requireAdmin(c: { req: { header: (k: string) => string | undefined } }) {
    const auth = extractAuth(c);
    return auth && auth.role === "admin" ? auth : null;
  }

  app.get("/admin/releases", (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    return c.json({ items: Array.from(store.releases.values()) });
  });

  app.post("/admin/releases", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const body = z
      .object({
        version: z.string().min(2),
        channel: z.enum(["stable", "beta"]).default("stable"),
        title: z.string().min(2),
        summary: z.string().default(""),
        release_notes: z.string().default(""),
        force_update: z.boolean().default(false),
        is_latest: z.boolean().default(false),
        is_published: z.boolean().default(true),
        artifacts: z.array(z.any()).default([]),
      })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid release", code: "INVALID_INPUT" }, 400);
    if (body.data.is_latest) {
      for (const r of store.releases.values()) r.is_latest = false;
    }
    const now = new Date().toISOString();
    const item: ReleaseItem = {
      id: `rel_${crypto.randomBytes(6).toString("hex")}`,
      ...body.data,
      released_at: now,
      updated_at: now,
      updated_by: "admin",
    };
    store.releases.set(item.id, item);
    return c.json({ release: item }, 201);
  });

  app.put("/admin/releases/:id", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const existing = store.releases.get(c.req.param("id"));
    if (!existing) return c.json({ error: "Release not found", code: "NOT_FOUND" }, 404);
    const patch = await c.req.json().catch(() => null);
    if (!patch || typeof patch !== "object") return c.json({ error: "Invalid release patch", code: "INVALID_INPUT" }, 400);
    if ((patch as { is_latest?: boolean }).is_latest) {
      for (const r of store.releases.values()) r.is_latest = false;
    }
    const updated: ReleaseItem = {
      ...existing,
      ...(patch as Partial<ReleaseItem>),
      id: existing.id,
      updated_at: new Date().toISOString(),
    };
    store.releases.set(existing.id, updated);
    return c.json({ release: updated });
  });

  app.delete("/admin/releases/:id", (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const existed = store.releases.delete(c.req.param("id"));
    if (!existed) return c.json({ error: "Release not found", code: "NOT_FOUND" }, 404);
    return c.json({ ok: true });
  });

  app.get("/admin/feedback", (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    return c.json({ items: Array.from(store.feedbacks.values()) });
  });

  app.patch("/admin/feedback/:id", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const item = store.feedbacks.get(c.req.param("id"));
    if (!item) return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
    const body = z
      .object({ status: z.enum(["open", "triaged", "resolved", "closed"]) })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid status", code: "INVALID_INPUT" }, 400);
    item.status = body.data.status;
    item.updated_at = new Date().toISOString();
    return c.json({ feedback: item });
  });

  app.delete("/admin/feedback/:id", (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const existed = store.feedbacks.delete(c.req.param("id"));
    if (!existed) return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
    return c.json({ ok: true });
  });

  app.get("/admin/contacts", (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const items = Array.from(store.contacts.values()).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    return c.json({ items });
  });

  app.patch("/admin/contacts/:id", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const item = store.contacts.get(c.req.param("id"));
    if (!item) return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
    const body = z
      .object({ status: z.enum(["open", "replied", "closed"]) })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid status", code: "INVALID_INPUT" }, 400);
    item.status = body.data.status;
    item.updated_at = new Date().toISOString();
    return c.json({ contact: item });
  });

  app.put("/admin/system-config", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const patch = await c.req.json().catch(() => null);
    if (!patch || typeof patch !== "object") return c.json({ error: "Invalid config", code: "INVALID_INPUT" }, 400);
    store.systemConfig = { ...store.systemConfig, ...patch };
    return c.json({ system: store.systemConfig });
  });

  return app;
}
