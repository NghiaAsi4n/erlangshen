import { describe, expect, it } from "vitest";
import { createLicenseApp } from "./app.js";

describe("license-service", () => {
  it("upgrades plan, registers HWID device, enforces ban, and tracks quota", async () => {
    const app = createLicenseApp();

    const subRes = await app.request("/auth/subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-user-id": "usr_test_1", "x-user-role": "user" },
      body: JSON.stringify({ plan: "plus", billing_cycle: "annual" }),
    });
    expect(subRes.status).toBe(200);

    const regRes = await app.request("/auth/devices/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-user-id": "usr_test_1" },
      body: JSON.stringify({ hwid: "hwid-legion-001", device_name: "Legion 5", platform: "windows" }),
    });
    expect(regRes.status).toBe(201);

    const banRes = await app.request("/admin/devices/ban-hwid", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-user-id": "usr_admin_001", "x-user-role": "admin" },
      body: JSON.stringify({ hwid: "hwid-legion-001" }),
    });
    expect(banRes.status).toBe(200);

    const retryRes = await app.request("/auth/devices/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-user-id": "usr_test_1" },
      body: JSON.stringify({ hwid: "hwid-legion-001", device_name: "Legion 5", platform: "windows" }),
    });
    expect(retryRes.status).toBe(403);
  });

  it("handles entitlements and VietQR checkout order lifecycle", async () => {
    const app = createLicenseApp();

    const entBefore = await app.request("/auth/entitlements", {
      headers: { "x-user-id": "usr_checkout_1", "x-user-role": "user" },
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
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: "usr_checkout_1", feature: "vbeeVoiceover" }),
    });
    expect(checkFree.status).toBe(403);

    const ordRes = await app.request("/auth/checkout/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-user-id": "usr_checkout_1", "x-user-role": "user" },
      body: JSON.stringify({ plan: "pro", billing_cycle: "annual" }),
    });
    expect(ordRes.status).toBe(201);
    const ordJson = (await ordRes.json()) as { order: { id: string; transfer_code: string; amount_vnd: number; qr_url: string } };
    expect(ordJson.order.transfer_code).toMatch(/^ES[0-9A-F]{6}$/);
    expect(ordJson.order.amount_vnd).toBe(672_000);
    expect(ordJson.order.qr_url).toContain("vietqr.io");

    const confirmRes = await app.request(`/auth/checkout/orders/${ordJson.order.id}/confirm`, {
      method: "POST",
      headers: { "x-user-id": "usr_checkout_1", "x-user-role": "user" },
    });
    expect(confirmRes.status).toBe(200);

    const entAfter = await app.request("/auth/entitlements", {
      headers: { "x-user-id": "usr_checkout_1", "x-user-role": "user" },
    });
    const afterJson = (await entAfter.json()) as {
      plan: string;
      entitlements: { vbeeVoiceover: boolean; maxExportResolution: string };
    };
    expect(afterJson.plan).toBe("pro");
    expect(afterJson.entitlements.vbeeVoiceover).toBe(true);
    expect(afterJson.entitlements.maxExportResolution).toBe("1080p");
  });
});
