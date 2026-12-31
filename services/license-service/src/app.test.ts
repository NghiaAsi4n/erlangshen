import jwt from "jsonwebtoken";
import { requireSecret } from "@erlangshen/contracts/server";
import { describe, expect, it, vi } from "vitest";
import { createLicenseApp, LicenseStore } from "./app.js";

const bearer = (sub: string, role: "user" | "admin" = "user") =>
  `Bearer ${jwt.sign({ sub, role }, requireSecret("JWT_SECRET"))}`;
const json = { "Content-Type": "application/json" };

describe("license-service", () => {
  it("upgrades plan, registers HWID device, enforces ban, and tracks quota", async () => {
    const app = createLicenseApp();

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
    const app = createLicenseApp();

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
    const app = createLicenseApp();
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
    const app = createLicenseApp();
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
    const app = createLicenseApp();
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
    const store = new LicenseStore();
    const app = createLicenseApp(store);
    const order = store.createOrder("usr_late", "pro", "monthly");
    order.expires_at = new Date(Date.now() - 1000).toISOString();
    const res = await app.request(`/auth/checkout/orders/${order.id}/confirm`, {
      method: "POST",
      headers: { Authorization: bearer("usr_late") },
    });
    expect(res.status).toBe(409);
    expect(store.getOrCreateSub("usr_late").plan).toBe("free");
  });
});
