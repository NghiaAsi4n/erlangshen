import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { Hono } from "hono";
import { z } from "zod";
import {
  PLAN_CATALOG,
  type BillingCycle,
  type LicensedDevice,
  type PlanTier,
  type SubscriptionRecord,
} from "@erlangshen/contracts";

const JWT_SECRET = process.env.JWT_SECRET ?? "erlang_shen_super_secret_change_in_prod_2026";

interface AuthContext {
  userId: string;
  role: "user" | "admin";
}

function extractAuth(c: { req: { header: (k: string) => string | undefined } }): AuthContext | null {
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

export class LicenseStore {
  subscriptions = new Map<string, SubscriptionRecord>();
  devices = new Map<string, LicensedDevice>();
  bannedHwids = new Set<string>();
  quotaEvents: Array<{ user_id: string; credits: number; action: string; created_at: string }> = [];

  constructor() {
    const now = new Date().toISOString();
    const renew = new Date(Date.now() + 30 * 86400_000).toISOString();
    this.subscriptions.set("usr_admin_001", {
      user_id: "usr_admin_001",
      plan: "ultra",
      billing_cycle: "annual",
      status: "active",
      max_workstations: PLAN_CATALOG.ultra.maxWorkstations,
      monthly_quota_credits: PLAN_CATALOG.ultra.monthlyQuotaCredits,
      used_quota_credits: 420,
      renews_at: renew,
      updated_at: now,
    });
    this.subscriptions.set("usr_demo_001", {
      user_id: "usr_demo_001",
      plan: "pro",
      billing_cycle: "monthly",
      status: "active",
      max_workstations: PLAN_CATALOG.pro.maxWorkstations,
      monthly_quota_credits: PLAN_CATALOG.pro.monthlyQuotaCredits,
      used_quota_credits: 185,
      renews_at: renew,
      updated_at: now,
    });
    this.devices.set("dev_demo_001", {
      id: "dev_demo_001",
      user_id: "usr_demo_001",
      hwid: "demo-win64-workstation-001",
      device_name: "Studio Workstation (Windows)",
      platform: "windows",
      arch: "x64",
      app_version: "v0.1.0",
      status: "active",
      last_seen_at: now,
      created_at: now,
    });
  }

  getOrCreateSub(userId: string): SubscriptionRecord {
    const existing = this.subscriptions.get(userId);
    if (existing) return existing;
    const freeSub: SubscriptionRecord = {
      user_id: userId,
      plan: "free",
      billing_cycle: "monthly",
      status: "active",
      max_workstations: 0,
      monthly_quota_credits: 100,
      used_quota_credits: 0,
      renews_at: null,
      updated_at: new Date().toISOString(),
    };
    this.subscriptions.set(userId, freeSub);
    return freeSub;
  }

  setPlan(userId: string, plan: PlanTier, billingCycle: BillingCycle): SubscriptionRecord {
    const current = this.getOrCreateSub(userId);
    const now = new Date();
    const renewsAt =
      plan === "free"
        ? null
        : new Date(now.getTime() + (billingCycle === "annual" ? 365 : 30) * 86400_000).toISOString();
    const limits =
      plan === "free"
        ? { maxWorkstations: 0, monthlyQuotaCredits: 100 }
        : {
            maxWorkstations: PLAN_CATALOG[plan].maxWorkstations,
            monthlyQuotaCredits: PLAN_CATALOG[plan].monthlyQuotaCredits,
          };
    const updated: SubscriptionRecord = {
      ...current,
      plan,
      billing_cycle: billingCycle,
      status: "active",
      max_workstations: limits.maxWorkstations,
      monthly_quota_credits: limits.monthlyQuotaCredits,
      renews_at: renewsAt,
      updated_at: now.toISOString(),
    };
    this.subscriptions.set(userId, updated);
    return updated;
  }

  listUserDevices(userId: string): LicensedDevice[] {
    return Array.from(this.devices.values()).filter((d) => d.user_id === userId);
  }
}

export function createLicenseApp(store = new LicenseStore()) {
  const app = new Hono();

  app.get("/health", (c) =>
    c.json({
      service: "license-service",
      status: "ok",
      subscriptions: store.subscriptions.size,
      devices: store.devices.size,
      banned_hwids: store.bannedHwids.size,
    }),
  );

  // User subscription
  app.get("/auth/subscription", (c) => {
    const auth = extractAuth(c);
    if (!auth) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    return c.json({ subscription: store.getOrCreateSub(auth.userId), catalog: PLAN_CATALOG });
  });

  app.post("/auth/subscription", async (c) => {
    const auth = extractAuth(c);
    if (!auth) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const body = z
      .object({
        plan: z.enum(["free", "plus", "pro", "ultra"]),
        billing_cycle: z.enum(["monthly", "annual"]).default("monthly"),
      })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid plan selection", code: "INVALID_INPUT" }, 400);
    const sub = store.setPlan(auth.userId, body.data.plan, body.data.billing_cycle);
    return c.json({ subscription: sub });
  });

  // Licensed devices (HWID)
  app.get("/auth/devices", (c) => {
    const auth = extractAuth(c);
    if (!auth) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const sub = store.getOrCreateSub(auth.userId);
    const items = store.listUserDevices(auth.userId);
    const activeCount = items.filter((d) => d.status === "active").length;
    return c.json({ items, active_count: activeCount, max_workstations: sub.max_workstations });
  });

  app.post("/auth/devices/register", async (c) => {
    const auth = extractAuth(c);
    if (!auth) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const body = z
      .object({
        hwid: z.string().min(8).max(128),
        device_name: z.string().min(1).max(100),
        platform: z.enum(["windows", "macos", "linux"]).default("windows"),
        arch: z.string().default("x64"),
        app_version: z.string().default("v0.1.0"),
      })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid device payload", code: "INVALID_INPUT" }, 400);
    if (store.bannedHwids.has(body.data.hwid)) {
      return c.json({ error: "This hardware ID is banned", code: "HWID_BANNED" }, 403);
    }
    const sub = store.getOrCreateSub(auth.userId);
    const existing = store.listUserDevices(auth.userId).find((d) => d.hwid === body.data.hwid);
    const now = new Date().toISOString();
    if (existing && existing.status === "active") {
      existing.last_seen_at = now;
      existing.app_version = body.data.app_version;
      return c.json({ device: existing });
    }
    const activeCount = store.listUserDevices(auth.userId).filter((d) => d.status === "active").length;
    if (sub.max_workstations > 0 && activeCount >= sub.max_workstations) {
      return c.json(
        { error: "Workstation limit reached for your plan", code: "WORKSTATION_LIMIT_REACHED" },
        403,
      );
    }
    const device: LicensedDevice = {
      id: `dev_${crypto.randomBytes(6).toString("hex")}`,
      user_id: auth.userId,
      hwid: body.data.hwid,
      device_name: body.data.device_name,
      platform: body.data.platform,
      arch: body.data.arch,
      app_version: body.data.app_version,
      status: "active",
      last_seen_at: now,
      created_at: now,
    };
    store.devices.set(device.id, device);
    return c.json({ device }, 201);
  });

  app.post("/auth/devices/revoke", async (c) => {
    const auth = extractAuth(c);
    if (!auth) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const body = z.object({ device_id: z.string().min(1) }).safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Missing device_id", code: "INVALID_INPUT" }, 400);
    const device = store.devices.get(body.data.device_id);
    if (!device || device.user_id !== auth.userId) {
      return c.json({ error: "Device not found", code: "NOT_FOUND" }, 404);
    }
    device.status = "revoked";
    return c.json({ device });
  });

  // Internal AI Quota Consumption
  app.post("/internal/quota/consume", async (c) => {
    const body = z
      .object({ user_id: z.string().min(1), credits: z.number().int().positive(), action: z.string() })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid quota payload", code: "INVALID_INPUT" }, 400);
    const sub = store.getOrCreateSub(body.data.user_id);
    if (sub.used_quota_credits + body.data.credits > sub.monthly_quota_credits) {
      return c.json({ error: "Monthly AI quota exceeded", code: "QUOTA_EXCEEDED" }, 402);
    }
    sub.used_quota_credits += body.data.credits;
    store.quotaEvents.push({
      user_id: body.data.user_id,
      credits: body.data.credits,
      action: body.data.action,
      created_at: new Date().toISOString(),
    });
    return c.json({
      remaining_credits: sub.monthly_quota_credits - sub.used_quota_credits,
      used_quota_credits: sub.used_quota_credits,
    });
  });

  // Admin endpoints
  function requireAdmin(c: { req: { header: (k: string) => string | undefined } }) {
    const auth = extractAuth(c);
    return auth && auth.role === "admin" ? auth : null;
  }

  app.post("/admin/users/:id/subscription", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const body = z
      .object({
        plan: z.enum(["free", "plus", "pro", "ultra"]),
        billing_cycle: z.enum(["monthly", "annual"]).default("monthly"),
      })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid plan", code: "INVALID_INPUT" }, 400);
    return c.json({ subscription: store.setPlan(c.req.param("id"), body.data.plan, body.data.billing_cycle) });
  });

  app.get("/admin/devices", (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    return c.json({ items: Array.from(store.devices.values()), banned_hwids: Array.from(store.bannedHwids) });
  });

  app.post("/admin/devices/:id/revoke", (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const device = store.devices.get(c.req.param("id"));
    if (!device) return c.json({ error: "Device not found", code: "NOT_FOUND" }, 404);
    device.status = "revoked";
    return c.json({ device });
  });

  app.post("/admin/devices/ban-hwid", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const body = z.object({ hwid: z.string().min(4) }).safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid hwid", code: "INVALID_INPUT" }, 400);
    store.bannedHwids.add(body.data.hwid);
    for (const d of store.devices.values()) {
      if (d.hwid === body.data.hwid) d.status = "banned";
    }
    return c.json({ banned: true, hwid: body.data.hwid });
  });

  app.post("/admin/devices/unban-hwid", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const body = z.object({ hwid: z.string().min(4) }).safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid hwid", code: "INVALID_INPUT" }, 400);
    store.bannedHwids.delete(body.data.hwid);
    return c.json({ banned: false, hwid: body.data.hwid });
  });

  app.get("/admin/telemetry/quota", (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const totalUsed = Array.from(store.subscriptions.values()).reduce((a, s) => a + s.used_quota_credits, 0);
    return c.json({ total_used_credits: totalUsed, recent_events: store.quotaEvents.slice(-50) });
  });

  app.get("/admin/telemetry/activity", (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const days = Math.min(90, Math.max(1, Number(c.req.query("days") ?? 30)));
    return c.json({
      days,
      active_subscriptions: Array.from(store.subscriptions.values()).filter((s) => s.plan !== "free").length,
      active_devices: Array.from(store.devices.values()).filter((d) => d.status === "active").length,
    });
  });

  return app;
}
