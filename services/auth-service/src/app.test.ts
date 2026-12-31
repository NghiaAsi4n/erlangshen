import { describe, expect, it } from "vitest";
import { createAuthApp } from "./app.js";
import { AuthStore } from "./store.js";

describe("auth-service", () => {
  it("completes 2-step register, setup, and desktop pairing flow", async () => {
    const app = createAuthApp(await AuthStore.open());

    const initRes = await app.request("/auth/register/init", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "director@erlangshen.app", password: "Password@123" }),
    });
    expect(initRes.status).toBe(200);
    const initJson = (await initRes.json()) as { dev_pin: string };
    expect(initJson.dev_pin).toHaveLength(6);

    const verifyRes = await app.request("/auth/register/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "director@erlangshen.app", pin: initJson.dev_pin }),
    });
    expect(verifyRes.status).toBe(201);
    const verifyJson = (await verifyRes.json()) as { access_token: string; user: { is_setup_completed: boolean } };
    expect(verifyJson.user.is_setup_completed).toBe(false);

    const setupRes = await app.request("/auth/setup", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${verifyJson.access_token}`,
      },
      body: JSON.stringify({ user_name: "erlang_director", workspace_mode: "personal" }),
    });
    expect(setupRes.status).toBe(200);

    // Desktop pairing
    const flowRes = await app.request("/auth/desktop/flow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ device_name: "Legion Slim 5", platform: "windows", hwid: "hwid-1234567890" }),
    });
    expect(flowRes.status).toBe(201);
    const flowJson = (await flowRes.json()) as { flow_id: string; poll_token: string };

    const authzRes = await app.request("/auth/desktop/authorize", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${verifyJson.access_token}`,
      },
      body: JSON.stringify({ flow_id: flowJson.flow_id, approve: true }),
    });
    expect(authzRes.status).toBe(200);

    const pollRes = await app.request(
      `/auth/desktop/flow/${flowJson.flow_id}/status?poll_token=${flowJson.poll_token}`,
    );
    expect(pollRes.status).toBe(200);
    const pollJson = (await pollRes.json()) as { status: string; access_token: string };
    expect(pollJson.status).toBe("authorized");
    expect(pollJson.access_token).toBeTruthy();

    // Tokens can be picked up once only
    const again = await app.request(`/auth/desktop/flow/${flowJson.flow_id}/status?poll_token=${flowJson.poll_token}`);
    expect(await again.json()).toEqual({ status: "authorized" });
  });
});
