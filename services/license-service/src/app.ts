import jwt from "jsonwebtoken";
import { Hono } from "hono";
import { z } from "zod";
import { PLAN_CATALOG, PLAN_ENTITLEMENTS } from "@erlangshen/contracts";
import { isDevMode, RateLimiter, requireSecret, safeEqual } from "@erlangshen/contracts/server";
import { LicenseStore, paymentAccount } from "./store.js";

const JWT_SECRET = requireSecret("JWT_SECRET");
const INTERNAL_SECRET = requireSecret("INTERNAL_SERVICE_SECRET");
interface AuthContext {
  userId: string;
  role: "user" | "admin";
}

// Identity comes only from the signed token; x-user-* headers are never trusted here.
function extractAuth(c: { req: { header: (k: string) => string | undefined } }): AuthContext | null {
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

export function createLicenseApp(store: LicenseStore) {
  const app = new Hono();
  app.onError((err, c) => {
    console.error("[license-service] request failed:", err);
    return c.json({ error: "Internal error", code: "INTERNAL" }, 500);
  });
  const orderCreation = new RateLimiter(10, 60 * 60_000);

  app.get("/health", async (c) => {
    await store.db.query("SELECT 1");
    return c.json({ service: "license-service", status: "ok" });
  });

  // User subscription & entitlements
  app.get("/auth/subscription", async (c) => {
    const auth = extractAuth(c);
    if (!auth) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const subscription = await store.getSubscription(auth.userId);
    return c.json({
      subscription,
      entitlements: PLAN_ENTITLEMENTS[subscription.plan],
      catalog: PLAN_CATALOG,
      entitlement_catalog: PLAN_ENTITLEMENTS,
    });
  });

  app.get("/auth/entitlements", async (c) => {
    const auth = extractAuth(c);
    if (!auth) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const sub = await store.getSubscription(auth.userId);
    const activeDevices = (await store.listDevices(auth.userId)).filter((d) => d.status === "active").length;
    return c.json({
      plan: sub.plan,
      billing_cycle: sub.billing_cycle,
      entitlements: PLAN_ENTITLEMENTS[sub.plan],
      quota: {
        used: sub.used_quota_credits,
        limit: sub.monthly_quota_credits,
        remaining: Math.max(0, sub.monthly_quota_credits - sub.used_quota_credits),
      },
      workstations: {
        active: activeDevices,
        limit: sub.max_workstations,
      },
    });
  });

  app.get("/auth/entitlements/usage", async (c) => {
    const auth = extractAuth(c);
    if (!auth) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    return c.json({ items: await store.listQuotaEvents(auth.userId) });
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
    if (!isDevMode() && auth.role !== "admin" && body.data.plan !== "free") {
      return c.json(
        { error: "Use /auth/checkout/orders to upgrade in production", code: "CHECKOUT_REQUIRED" },
        402,
      );
    }
    const sub = await store.setPlan(auth.userId, body.data.plan, body.data.billing_cycle);
    return c.json({ subscription: sub, entitlements: PLAN_ENTITLEMENTS[sub.plan] });
  });

  // VietQR Checkout Orders
  app.post("/auth/checkout/orders", async (c) => {
    const auth = extractAuth(c);
    if (!auth) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const body = z
      .object({
        plan: z.enum(["plus", "pro", "ultra"]),
        billing_cycle: z.enum(["monthly", "annual"]).default("annual"),
      })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid checkout request", code: "INVALID_INPUT" }, 400);
    if (!orderCreation.hit(auth.userId)) {
      return c.json({ error: "Too many checkout orders, try again later", code: "RATE_LIMITED" }, 429);
    }
    const account = paymentAccount();
    if (!account) return c.json({ error: "Payments are not configured", code: "PAYMENTS_UNAVAILABLE" }, 503);
    const order = await store.createOrder(auth.userId, body.data.plan, body.data.billing_cycle, account);
    return c.json({ order, sandbox_mode: isDevMode() }, 201);
  });

  app.get("/auth/checkout/orders", async (c) => {
    const auth = extractAuth(c);
    if (!auth) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const items = await store.listOrders(auth.userId);
    return c.json({ items });
  });

  app.get("/auth/checkout/orders/:id", async (c) => {
    const auth = extractAuth(c);
    if (!auth) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const order = await store.getOrder(c.req.param("id"));
    if (!order || (order.user_id !== auth.userId && auth.role !== "admin")) {
      return c.json({ error: "Order not found", code: "NOT_FOUND" }, 404);
    }
    return c.json({ order });
  });

  app.post("/auth/checkout/orders/:id/confirm", async (c) => {
    const auth = extractAuth(c);
    const isInternal = safeEqual(c.req.header("x-internal-service-secret"), INTERNAL_SECRET);
    const order = await store.getOrder(c.req.param("id"));
    if (!order) return c.json({ error: "Order not found", code: "NOT_FOUND" }, 404);
    if (!isInternal) {
      if (!auth) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
      if (!isDevMode() && auth.role !== "admin") {
        return c.json({ error: "Webhook or admin confirmation required", code: "FORBIDDEN" }, 403);
      }
      if (order.user_id !== auth.userId && auth.role !== "admin") {
        return c.json({ error: "Forbidden", code: "FORBIDDEN" }, 403);
      }
    }
    const result = await store.markOrderPaid(order.id);
    if (!result) return c.json({ error: `Order is already ${order.status}`, code: "ORDER_INVALID_STATE" }, 409);
    return c.json({ ...result, entitlements: PLAN_ENTITLEMENTS[result.subscription.plan] });
  });

  app.post("/auth/checkout/orders/:id/cancel", async (c) => {
    const auth = extractAuth(c);
    if (!auth) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const order = await store.getOrder(c.req.param("id"));
    if (!order || (order.user_id !== auth.userId && auth.role !== "admin")) {
      return c.json({ error: "Order not found", code: "NOT_FOUND" }, 404);
    }
    const canceled = await store.cancelOrder(order.id);
    if (!canceled) return c.json({ error: "Cannot cancel a paid order", code: "ORDER_INVALID_STATE" }, 409);
    return c.json({ order: canceled });
  });

  // Licensed devices (HWID)
  app.get("/auth/devices", async (c) => {
    const auth = extractAuth(c);
    if (!auth) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const sub = await store.getSubscription(auth.userId);
    const items = await store.listDevices(auth.userId);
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
    const result = await store.registerDevice(auth.userId, body.data);
    if (result === "banned") return c.json({ error: "This hardware ID is banned", code: "HWID_BANNED" }, 403);
    if (result === "limit") {
      return c.json({ error: "Workstation limit reached for your plan", code: "WORKSTATION_LIMIT_REACHED" }, 403);
    }
    return c.json({ device: result.device }, result.created ? 201 : 200);
  });

  app.post("/auth/devices/revoke", async (c) => {
    const auth = extractAuth(c);
    if (!auth) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const body = z.object({ device_id: z.string().min(1) }).safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Missing device_id", code: "INVALID_INPUT" }, 400);
    const device = await store.revokeDevice(body.data.device_id, auth.userId);
    if (!device) return c.json({ error: "Device not found", code: "NOT_FOUND" }, 404);
    return c.json({ device });
  });

  // Service-to-service routes require the shared secret even inside the private network
  app.use("/internal/*", async (c, next) => {
    if (!safeEqual(c.req.header("x-internal-service-secret"), INTERNAL_SECRET)) {
      return c.json({ error: "Internal access only", code: "FORBIDDEN" }, 403);
    }
    await next();
  });

  // Internal entitlement check
  app.post("/internal/entitlements/check", async (c) => {
    const body = z
      .object({
        user_id: z.string().min(1),
        feature: z.enum([
          "analyseScenes",
          "scriptGeneration",
          "edgeTtsVoiceover",
          "vbeeVoiceover",
          "timelineEdit",
          "youtubeIngest",
          "mp4Export",
          "hardwareAcceleration",
          "prioritySupport",
        ]),
      })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid entitlement check", code: "INVALID_INPUT" }, 400);
    const sub = await store.getSubscription(body.data.user_id);
    const ent = PLAN_ENTITLEMENTS[sub.plan];
    const allowed = Boolean(ent[body.data.feature]);
    return c.json({ allowed, plan: sub.plan, entitlements: ent }, allowed ? 200 : 403);
  });

  // Internal AI quota: a charge is pending until the caller settles or refunds it
  app.post("/internal/quota/consume", async (c) => {
    const body = z
      .object({ user_id: z.string().min(1), credits: z.number().int().positive(), action: z.string() })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid quota payload", code: "INVALID_INPUT" }, 400);
    const charge = await store.consumeQuota(body.data.user_id, body.data.credits, body.data.action);
    if (!charge) return c.json({ error: "Monthly AI quota exceeded", code: "QUOTA_EXCEEDED" }, 402);
    return c.json({
      charge_id: charge.chargeId,
      remaining_credits: charge.subscription.monthly_quota_credits - charge.subscription.used_quota_credits,
      used_quota_credits: charge.subscription.used_quota_credits,
    });
  });

  const ChargeRef = z.object({ user_id: z.string().min(1), charge_id: z.number().int().positive() });

  app.post("/internal/quota/settle", async (c) => {
    const body = ChargeRef.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid quota payload", code: "INVALID_INPUT" }, 400);
    const settled = await store.settleCharge(body.data.user_id, body.data.charge_id);
    if (!settled) return c.json({ error: "No such pending charge", code: "CHARGE_NOT_PENDING" }, 409);
    return c.json({ ok: true });
  });

  // Gives credits back when the provider failed after they were taken
  app.post("/internal/quota/refund", async (c) => {
    const body = ChargeRef.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid quota payload", code: "INVALID_INPUT" }, 400);
    const refunded = await store.refundCharge(body.data.user_id, body.data.charge_id);
    if (!refunded) return c.json({ error: "No such pending charge", code: "CHARGE_NOT_PENDING" }, 409);
    return c.json({ ok: true });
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
    return c.json({ subscription: await store.setPlan(c.req.param("id"), body.data.plan, body.data.billing_cycle) });
  });

  app.get("/admin/orders", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const items = await store.listOrders();
    return c.json({ items });
  });

  app.post("/admin/orders/:id/approve", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const order = await store.getOrder(c.req.param("id"));
    if (!order) return c.json({ error: "Order not found", code: "NOT_FOUND" }, 404);
    // An admin may accept a late transfer, but not one the customer canceled
    const result = await store.markOrderPaid(order.id, { allowExpired: true });
    if (!result) return c.json({ error: `Order is already ${order.status}`, code: "ORDER_INVALID_STATE" }, 409);
    return c.json(result);
  });

  app.get("/admin/devices", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    return c.json({ items: await store.listDevices(), banned_hwids: await store.listBannedHwids() });
  });

  app.post("/admin/devices/:id/revoke", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const device = await store.revokeDevice(c.req.param("id"));
    if (!device) return c.json({ error: "Device not found", code: "NOT_FOUND" }, 404);
    return c.json({ device });
  });

  app.post("/admin/devices/ban-hwid", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const body = z.object({ hwid: z.string().min(4) }).safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid hwid", code: "INVALID_INPUT" }, 400);
    await store.banHwid(body.data.hwid);
    return c.json({ banned: true, hwid: body.data.hwid });
  });

  app.post("/admin/devices/unban-hwid", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const body = z.object({ hwid: z.string().min(4) }).safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid hwid", code: "INVALID_INPUT" }, 400);
    await store.unbanHwid(body.data.hwid);
    return c.json({ banned: false, hwid: body.data.hwid });
  });

  app.get("/admin/telemetry/quota", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    return c.json(await store.quotaTelemetry());
  });

  app.get("/admin/telemetry/activity", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const days = Math.min(90, Math.max(1, Number(c.req.query("days") ?? 30)));
    return c.json({ days, ...(await store.activityTelemetry()) });
  });

  return app;
}
