import jwt from "jsonwebtoken";
import { requireSecret } from "@erlangshen/contracts/server";
import { describe, expect, it, vi } from "vitest";
import type { Db } from "@erlangshen/contracts/db";
import { createLicenseApp } from "./app.js";
import { LicenseStore, paymentAccount } from "./store.js";

const bearer = (sub: string, role: "user" | "admin" = "user") =>
  `Bearer ${jwt.sign({ sub, role }, requireSecret("JWT_SECRET"))}`;
const json = { "Content-Type": "application/json" };

// Starting an embedded database takes seconds, so tests share one and begin from empty tables
let db: Db | undefined;
async function setup() {
  db ??= (await LicenseStore.open()).db;
  await db.query("TRUNCATE subscriptions, devices, orders, banned_hwids, quota_events");
  const store = await LicenseStore.open(db);
  return { store, app: createLicenseApp(store) };
}

describe("license-service", () => {
  it("upgrades plan, registers HWID device, enforces ban, and tracks quota", async () => {
    const { app } = await setup();

    const subRes = await app.request("/auth/subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: bearer("usr_test_1") },
      body: JSON.stringify({ plan: "plus", billing_cycle: "annual" }),
    });
    expect(subRes.status).toBe(200);

    const regRes = await app.request("/auth/devices/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: bearer("usr_test_1") },
      body: JSON.stringify({ hwid: "hwid-legion-001", device_name: "Legion 5", platform: "windows" }),
    });
    expect(regRes.status).toBe(201);

    const banRes = await app.request("/admin/devices/ban-hwid", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: bearer("usr_admin_001", "admin") },
      body: JSON.stringify({ hwid: "hwid-legion-001" }),
    });
    expect(banRes.status).toBe(200);

    const retryRes = await app.request("/auth/devices/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: bearer("usr_test_1") },
      body: JSON.stringify({ hwid: "hwid-legion-001", device_name: "Legion 5", platform: "windows" }),
    });
    expect(retryRes.status).toBe(403);
  });

  it("handles entitlements and VietQR checkout order lifecycle", async () => {
    const { app } = await setup();

    const entBefore = await app.request("/auth/entitlements", {
      headers: { Authorization: bearer("usr_checkout_1") },
    });
    expect(entBefore.status).toBe(200);
    const beforeJson = (await entBefore.json()) as {
      plan: string;
      entitlements: { vbeeVoiceover: boolean; mp4Export: boolean };
    };
    expect(beforeJson.plan).toBe("free");
    expect(beforeJson.entitlements.vbeeVoiceover).toBe(false);
    expect(beforeJson.entitlements.mp4Export).toBe(false);

    const checkFree = await app.request("/internal/entitlements/check", {
      method: "POST",
      headers: { ...json, "x-internal-service-secret": requireSecret("INTERNAL_SERVICE_SECRET") },
      body: JSON.stringify({ user_id: "usr_checkout_1", feature: "vbeeVoiceover" }),
    });
    expect(checkFree.status).toBe(403);

    const ordRes = await app.request("/auth/checkout/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: bearer("usr_checkout_1") },
      body: JSON.stringify({ plan: "pro", billing_cycle: "annual" }),
    });
    expect(ordRes.status).toBe(201);
    const ordJson = (await ordRes.json()) as { order: { id: string; transfer_code: string; amount_vnd: number; qr_url: string } };
    expect(ordJson.order.transfer_code).toMatch(/^ES[0-9A-F]{6}$/);
    expect(ordJson.order.amount_vnd).toBe(672_000);
    expect(ordJson.order.qr_url).toContain("vietqr.io");

    const confirmRes = await app.request(`/auth/checkout/orders/${ordJson.order.id}/confirm`, {
      method: "POST",
      headers: { Authorization: bearer("usr_checkout_1") },
    });
    expect(confirmRes.status).toBe(200);

    const entAfter = await app.request("/auth/entitlements", {
      headers: { Authorization: bearer("usr_checkout_1") },
    });
    const afterJson = (await entAfter.json()) as {
      plan: string;
      entitlements: { vbeeVoiceover: boolean; maxExportResolution: string };
    };
    expect(afterJson.plan).toBe("pro");
    expect(afterJson.entitlements.vbeeVoiceover).toBe(true);
    expect(afterJson.entitlements.maxExportResolution).toBe("1080p");
  });

  it("ignores identity headers and requires the secret on internal routes", async () => {
    const { app } = await setup();
    const spoof = { "x-user-id": "attacker", "x-user-role": "admin" };
    expect((await app.request("/admin/devices", { headers: spoof })).status).toBe(403);
    expect((await app.request("/auth/subscription", { headers: spoof })).status).toBe(401);

    const consume = (headers: Record<string, string>) =>
      app.request("/internal/quota/consume", {
        method: "POST",
        headers: { ...json, ...headers },
        body: JSON.stringify({ user_id: "usr_demo_001", credits: 1, action: "test" }),
      });
    expect((await consume({})).status).toBe(403);
    expect((await consume({ "x-internal-service-secret": "wrong" })).status).toBe(403);
    expect((await consume({ "x-internal-service-secret": requireSecret("INTERNAL_SERVICE_SECRET") })).status).toBe(200);
  });

  it("does not let users upgrade or confirm their own order outside dev mode", async () => {
    const { app } = await setup();
    const headers = { ...json, Authorization: bearer("usr_buyer") };
    const order = (await (
      await app.request("/auth/checkout/orders", { method: "POST", headers, body: JSON.stringify({ plan: "pro" }) })
    ).json()) as { order: { id: string } };
    vi.stubEnv("NODE_ENV", ""); // unset must behave like production
    try {
      const upgrade = await app.request("/auth/subscription", {
        method: "POST",
        headers,
        body: JSON.stringify({ plan: "ultra" }),
      });
      expect(upgrade.status).toBe(402);
      const confirm = await app.request(`/auth/checkout/orders/${order.order.id}/confirm`, { method: "POST", headers });
      expect(confirm.status).toBe(403);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("enforces the plan's workstation limit, including zero on the free plan", async () => {
    const { app } = await setup();
    const headers = { ...json, Authorization: bearer("usr_limits") };
    const register = async (hwid: string) =>
      (await app.request("/auth/devices/register", { method: "POST", headers, body: JSON.stringify({ hwid, device_name: "PC" }) }))
        .status;
    expect(await register("hwid-aaaa-1")).toBe(403);
    await app.request("/auth/subscription", { method: "POST", headers, body: JSON.stringify({ plan: "plus" }) });
    expect(await register("hwid-aaaa-1")).toBe(201);
    expect(await register("hwid-aaaa-2")).toBe(403);
  });

  it("refuses to confirm an order after it expires", async () => {
    const { store, app } = await setup();
    const order = await store.createOrder("usr_late", "pro", "monthly", paymentAccount()!);
    await store.db.query("UPDATE orders SET expires_at = now() - interval '1 second'");
    const res = await app.request(`/auth/checkout/orders/${order.id}/confirm`, {
      method: "POST",
      headers: { Authorization: bearer("usr_late") },
    });
    expect(res.status).toBe(409);
    expect((await store.getSubscription("usr_late")).plan).toBe("free");
  });

  it("never spends more credits than the plan has, even in parallel", async () => {
    const { store } = await setup();
    const results = await Promise.all(Array.from({ length: 5 }, () => store.consumeQuota("usr_free", 30, "test")));
    const charges = results.filter((r) => r !== undefined);
    expect(charges).toHaveLength(3);
    const used = async () => (await store.getSubscription("usr_free")).used_quota_credits;
    expect(await used()).toBe(90);
    expect(await store.refundCharge("usr_other", charges[0].chargeId)).toBe(false); // someone else's charge
    expect(await store.refundCharge("usr_free", charges[0].chargeId)).toBe(true);
    expect(await store.refundCharge("usr_free", charges[0].chargeId)).toBe(false); // only once
    expect(await store.settleCharge("usr_free", charges[1].chargeId)).toBe(true);
    expect(await store.refundCharge("usr_free", charges[1].chargeId)).toBe(false); // the result was delivered
    expect(await used()).toBe(60);
  });

  it("returns a charge that was never settled, once, and leaves settled and recent ones alone", async () => {
    const { store, app } = await setup();
    const charge = async (credits: number) => (await store.consumeQuota("usr_lost", credits, "script_generate"))!.chargeId;
    await charge(9);
    await store.settleCharge("usr_lost", await charge(5));
    await store.db.query("UPDATE quota_events SET created_at = now() - interval '31 minutes'");
    // Keeps the test right in the first half hour of a month too
    await store.db.query("UPDATE subscriptions SET quota_month = date_trunc('month', now() - interval '31 minutes')");
    await charge(3);
    await Promise.all([store.getSubscription("usr_lost"), store.getSubscription("usr_lost")]);
    const events = await store.listQuotaEvents("usr_lost");
    expect(events.filter((e) => e.credits < 0).map((e) => [e.action, e.credits])).toEqual([["script_generate_refund", -9]]);

    const internal = { ...json, "x-internal-service-secret": requireSecret("INTERNAL_SERVICE_SECRET") };
    const settle = (body: unknown, headers: Record<string, string> = internal) =>
      app.request("/internal/quota/settle", { method: "POST", headers, body: JSON.stringify(body) });
    const last = { user_id: "usr_lost", charge_id: await charge(1) };
    expect((await settle(last, json)).status).toBe(403);
    expect((await settle({ user_id: "usr_lost" })).status).toBe(400);
    expect((await settle(last)).status).toBe(200);
    expect((await settle(last)).status).toBe(409);
  });

  it("does not add the credits of last month's charge to this month", async () => {
    const { store } = await setup();
    const old = (await store.consumeQuota("usr_m", 9, "test"))!.chargeId;
    await store.db.query("UPDATE quota_events SET created_at = created_at - interval '1 month'");
    await store.db.query("UPDATE subscriptions SET used_quota_credits = 20");
    expect(await store.refundCharge("usr_m", old)).toBe(true);
    expect((await store.getSubscription("usr_m")).used_quota_credits).toBe(20);
  });

  it("shows users the history of their own credits only, newest first", async () => {
    const { store, app } = await setup();
    const charge = await store.consumeQuota("usr_h", 9, "script_generate");
    await store.refundCharge("usr_h", charge!.chargeId);
    await store.consumeQuota("usr_other", 2, "voice_synthesize");
    const res = await app.request("/auth/entitlements/usage", { headers: { Authorization: bearer("usr_h") } });
    const { items } = (await res.json()) as { items: { credits: number; action: string }[] };
    expect(items.map((e) => [e.action, e.credits])).toEqual([["script_generate_refund", -9], ["script_generate", 9]]);
    expect((await app.request("/auth/entitlements/usage")).status).toBe(401);
  });

  it("resets the quota each month and ends a plan that was not renewed", async () => {
    const { store } = await setup();
    await store.setPlan("usr_a", "pro", "monthly");
    await store.consumeQuota("usr_a", 500, "test");
    await store.db.query("UPDATE subscriptions SET quota_month = quota_month - interval '1 month'");
    expect(await store.getSubscription("usr_a")).toMatchObject({ plan: "pro", used_quota_credits: 0 });
    await store.db.query("UPDATE subscriptions SET renews_at = now() - interval '1 second'");
    expect(await store.getSubscription("usr_a")).toMatchObject({ plan: "free", max_workstations: 0, renews_at: null });
  });

  it("grants a paid order once and refuses to approve a canceled one", async () => {
    const { store } = await setup();
    const order = await store.createOrder("usr_b", "plus", "monthly", paymentAccount()!);
    const first = await store.markOrderPaid(order.id);
    const second = await store.markOrderPaid(order.id);
    expect(second?.subscription.renews_at).toBe(first?.subscription.renews_at);
    expect(await store.cancelOrder(order.id)).toBeUndefined();
    const canceled = await store.createOrder("usr_b", "ultra", "monthly", paymentAccount()!);
    await store.cancelOrder(canceled.id);
    expect(await store.markOrderPaid(canceled.id, { allowExpired: true })).toBeUndefined();
  });

  it("does not take orders without a configured bank account outside dev mode", async () => {
    const { app } = await setup();
    const headers = { ...json, Authorization: bearer("usr_c") };
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VIETQR_ACCOUNT_NO", "");
    try {
      const res = await app.request("/auth/checkout/orders", {
        method: "POST",
        headers,
        body: JSON.stringify({ plan: "pro" }),
      });
      expect(res.status).toBe(503);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
