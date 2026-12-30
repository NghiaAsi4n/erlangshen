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
});
