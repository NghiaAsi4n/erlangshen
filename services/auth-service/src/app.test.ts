import { describe, expect, it } from "vitest";
import { createAuthApp } from "./app.js";
import { AuthStore } from "./store.js";

describe("auth-service", () => {
  it("completes Google sign-up, setup, and desktop pairing flow", async () => {
    const app = createAuthApp(await AuthStore.open(), "client-id", async () => ({
      sub: "g-1",
      email: "director@gmail.com",
      name: "Director",
      ownsEmail: true,
    }));

    const verifyRes = await app.request("/auth/google", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-registrations": "enabled" }, // set by api-gateway
      body: JSON.stringify({ credential: "token" }),
    });
    expect(verifyRes.status).toBe(200);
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
