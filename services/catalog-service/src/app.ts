import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { Hono } from "hono";
import { z } from "zod";
import type { ContactMessage, FeedbackItem, PublicSystemInfo, ReleaseItem } from "@erlangshen/contracts";
import { requireSecret } from "@erlangshen/contracts/server";
import type { CatalogStore } from "./store.js";

const JWT_SECRET = requireSecret("JWT_SECRET");

const MAX_ATTACHMENT_BYTES_TOTAL = 100 * 1024 * 1024; // attachments are kept in the database

/** Only https or same-site paths, so a stored link can never be javascript: or another scheme. */
const safeLink = z.string().max(2000).regex(/^(https:\/\/|\/(?![/\\]))/, "Must be an https URL or a site path");

const artifactSchema = z.object({
  platform: z.enum(["windows", "macos", "linux"]),
  arch: z.enum(["x64", "arm64"]),
  filename: z.string().regex(/^[\w.+-]{1,180}$/),
  download_url: safeLink,
  sha256: z.string().regex(/^[a-f0-9]{64}$/i),
  size_label: z.string().max(40),
  verify_cmd: z.string().max(300),
});

const releaseFields = {
  version: z.string().min(2).max(40),
  channel: z.enum(["stable", "beta"]),
  title: z.string().min(2).max(200),
  summary: z.string().max(2000),
  release_notes: z.string().max(20_000),
  force_update: z.boolean(),
  is_latest: z.boolean(),
  is_published: z.boolean(),
  artifacts: z.array(artifactSchema).max(20),
};
const releasePatchSchema = z.object(releaseFields).partial().strict();

const systemConfigPatchSchema = z
  .object({
    site_name: z.string().min(1).max(80),
    support_email: z.string().email(),
    registrations_enabled: z.boolean(),
    desktop_login_enabled: z.boolean(),
    maintenance_mode: z.boolean(),
    min_desktop_version: z.string().max(40),
    default_ai_model: z.string().max(80),
    announcement: z
      .object({
        enabled: z.boolean(),
        variant: z.enum(["info", "warning", "success"]),
        text_en: z.string().max(300),
        text_vi: z.string().max(300),
        link_url: safeLink,
      })
      .strict(),
    feature_flags: z
      .object({
        cli_access: z.boolean(),
        local_asr_models: z.boolean(),
        paddle_checkout: z.boolean(),
        public_feedback: z.boolean(),
      })
      .strict(),
  })
  .partial()
  .strict();

// Identity comes only from the signed token; x-user-* headers are never trusted here.
function extractAuth(c: { req: { header: (k: string) => string | undefined } }) {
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

export function createCatalogApp(store: CatalogStore) {
  const app = new Hono();
  app.onError((err, c) => {
    console.error("[catalog-service] request failed:", err);
    return c.json({ error: "Internal error", code: "INTERNAL" }, 500);
  });

  app.get("/health", async (c) => {
    await store.db.query("SELECT 1");
    return c.json({ service: "catalog-service", status: "ok" });
  });

  app.get("/locale/detect", async (c) => {
    const accept = (c.req.header("accept-language") ?? "").toLowerCase();
    const lang = accept.includes("vi") ? "vi" : "en";
    return c.json({ language: lang, source: "accept_language", theme: "dark" });
  });

  app.get("/public/system", async (c) => {
    const latest = (await store.releases.list()).find((r) => r.is_latest && r.is_published) ?? null;
    const payload: PublicSystemInfo = {
      ...(await store.getSystemConfig()),
      latest_release: latest,
      server_time: new Date().toISOString(),
    };
    return c.json(payload);
  });

  app.get("/public/releases", async (c) => {
    const items = (await store.releases.list())
      .filter((r) => r.is_published)
      .sort((a, b) => Date.parse(b.released_at) - Date.parse(a.released_at));
    return c.json({ items });
  });

  // Roadmap
  app.get("/public/roadmap", async (c) => {
    const items = await store.listRoadmap();
    return c.json({ items });
  });

  app.post("/public/roadmap/:id/vote", async (c) => {
    // One vote per account, or per address for visitors; repeats leave the count unchanged
    const voter = extractAuth(c)?.userId ?? c.req.header("x-forwarded-for") ?? "direct";
    const item = await store.vote(c.req.param("id"), voter);
    if (!item) return c.json({ error: "Roadmap item not found", code: "NOT_FOUND" }, 404);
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
    await store.contacts.put(item);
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
        attachment_data_url: z
          .string()
          .max(3_000_000)
          .regex(/^data:(image\/(png|jpeg|webp|gif)|text\/plain);base64,/)
          .optional(),
      })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid feedback payload", code: "INVALID_INPUT" }, 400);
    const attachmentBytes = body.data.attachment_data_url?.length ?? 0;
    if (attachmentBytes > 0 && attachmentBytes + (await store.attachmentBytes()) > MAX_ATTACHMENT_BYTES_TOTAL) {
      return c.json({ error: "Attachments are temporarily unavailable", code: "STORAGE_FULL" }, 503);
    }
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
    await store.feedbacks.put(item);
    return c.json({ feedback: item }, 201);
  });

  app.get("/feedback/mine", async (c) => {
    const auth = extractAuth(c);
    if (!auth) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const items = (await store.feedbacks.list()).filter((f) => f.user_id === auth.userId);
    return c.json({ items });
  });

  // Admin
  function requireAdmin(c: { req: { header: (k: string) => string | undefined } }) {
    const auth = extractAuth(c);
    return auth && auth.role === "admin" ? auth : null;
  }

  app.get("/admin/releases", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    return c.json({ items: await store.releases.list() });
  });

  app.post("/admin/releases", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const body = z
      .object({
        version: releaseFields.version,
        channel: releaseFields.channel.default("stable"),
        title: releaseFields.title,
        summary: releaseFields.summary.default(""),
        release_notes: releaseFields.release_notes.default(""),
        force_update: releaseFields.force_update.default(false),
        is_latest: releaseFields.is_latest.default(false),
        is_published: releaseFields.is_published.default(true),
        artifacts: releaseFields.artifacts.default([]),
      })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid release", code: "INVALID_INPUT" }, 400);
    if (body.data.is_latest) {
      await store.clearLatestRelease();
    }
    const now = new Date().toISOString();
    const item: ReleaseItem = {
      id: `rel_${crypto.randomBytes(6).toString("hex")}`,
      ...body.data,
      released_at: now,
      updated_at: now,
      updated_by: "admin",
    };
    await store.releases.put(item);
    return c.json({ release: item }, 201);
  });

  app.put("/admin/releases/:id", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const existing = await store.releases.get(c.req.param("id"));
    if (!existing) return c.json({ error: "Release not found", code: "NOT_FOUND" }, 404);
    const patch = releasePatchSchema.safeParse(await c.req.json().catch(() => null));
    if (!patch.success) return c.json({ error: "Invalid release patch", code: "INVALID_INPUT" }, 400);
    if (patch.data.is_latest) {
      await store.clearLatestRelease();
    }
    const updated: ReleaseItem = {
      ...existing,
      ...patch.data,
      id: existing.id,
      updated_at: new Date().toISOString(),
    };
    await store.releases.put(updated);
    return c.json({ release: updated });
  });

  app.delete("/admin/releases/:id", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const existed = await store.releases.delete(c.req.param("id"));
    if (!existed) return c.json({ error: "Release not found", code: "NOT_FOUND" }, 404);
    return c.json({ ok: true });
  });

  app.get("/admin/feedback", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    return c.json({ items: await store.feedbacks.list() });
  });

  app.patch("/admin/feedback/:id", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const item = await store.feedbacks.get(c.req.param("id"));
    if (!item) return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
    const body = z
      .object({ status: z.enum(["open", "triaged", "resolved", "closed"]) })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid status", code: "INVALID_INPUT" }, 400);
    item.status = body.data.status;
    item.updated_at = new Date().toISOString();
    await store.feedbacks.put(item);
    return c.json({ feedback: item });
  });

  app.delete("/admin/feedback/:id", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const existed = await store.feedbacks.delete(c.req.param("id"));
    if (!existed) return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
    return c.json({ ok: true });
  });

  app.get("/admin/contacts", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const items = (await store.contacts.list()).reverse();
    return c.json({ items });
  });

  app.patch("/admin/contacts/:id", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const item = await store.contacts.get(c.req.param("id"));
    if (!item) return c.json({ error: "Not found", code: "NOT_FOUND" }, 404);
    const body = z
      .object({ status: z.enum(["open", "replied", "closed"]) })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid status", code: "INVALID_INPUT" }, 400);
    item.status = body.data.status;
    item.updated_at = new Date().toISOString();
    await store.contacts.put(item);
    return c.json({ contact: item });
  });

  app.put("/admin/system-config", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const patch = systemConfigPatchSchema.safeParse(await c.req.json().catch(() => null));
    if (!patch.success) return c.json({ error: "Invalid config", code: "INVALID_INPUT" }, 400);
    return c.json({ system: await store.patchSystemConfig(patch.data) });
  });

  return app;
}
