import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isDevMode, requireSecret } from "@erlangshen/contracts/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createAuthApp } from "./app.js";
import { AuthStore } from "./store.js";

const DEMO = { email: "demo@erlangshen.app", password: "Demo@123456" };

function setup() {
  const store = new AuthStore(null);
  const app = createAuthApp(store);
  const call = async (route: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await app.request(route, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, data: (await res.json()) as Record<string, any> };
  };
  return { store, call };
}

const wrongPin = (pin: string) => (pin === "111111" ? "222222" : "111111");

afterEach(() => vi.unstubAllEnvs());

describe("auth-service security", () => {
  it("discards a PIN after five wrong guesses", async () => {
    const { call } = setup();
    const { data } = await call("/auth/forgot-password/init", { email: DEMO.email });
    for (let i = 0; i < 5; i++) {
      const r = await call("/auth/forgot-password/verify-pin", { email: DEMO.email, pin: wrongPin(data.dev_pin) });
      expect(r.status).toBe(400);
    }
    const r = await call("/auth/forgot-password/reset", {
      email: DEMO.email,
      pin: data.dev_pin,
      new_password: "new-password-1",
    });
    expect(r.status).toBe(400);
  });

  it("limits PIN issuing equally for known and unknown emails", async () => {
    const { call } = setup();
    for (const email of [DEMO.email, "nobody@example.com"]) {
      for (let i = 0; i < 5; i++) expect((await call("/auth/forgot-password/init", { email })).status).toBe(200);
      expect((await call("/auth/forgot-password/init", { email })).status).toBe(429);
    }
  });

  it("blocks repeated login failures per address, not for the whole account", async () => {
    const { call } = setup();
    const from = (ip: string) => ({ "x-forwarded-for": ip });
    for (let i = 0; i < 10; i++) {
      expect((await call("/auth/login", { ...DEMO, password: "nope" }, from("1.1.1.1"))).status).toBe(401);
    }
    expect((await call("/auth/login", DEMO, from("1.1.1.1"))).status).toBe(429);
    expect((await call("/auth/login", DEMO, from("2.2.2.2"))).status).toBe(200);
  });

  it("rejects access tokens once their session is revoked", async () => {
    const { store, call } = setup();
    const { data } = await call("/auth/login", DEMO);
    const headers = { Authorization: `Bearer ${data.access_token}` };
    expect((await call("/auth/me", undefined, headers)).status).toBe(200);
    store.revokeAllUserSessions(data.user.id);
    expect((await call("/auth/me", undefined, headers)).status).toBe(401);
  });

  it("requires current-email authorization before resending a change PIN", async () => {
    const { call } = setup();
    const { data } = await call("/auth/login", DEMO);
    const r = await call(
      "/auth/email/change-resend-new",
      { new_email: "new@example.com" },
      { Authorization: `Bearer ${data.access_token}` },
    );
    expect(r.status).toBe(403);
  });

  it("does not approve a desktop flow twice", async () => {
    const { call } = setup();
    const headers = { Authorization: `Bearer ${(await call("/auth/login", DEMO)).data.access_token}` };
    const flow = (await call("/auth/desktop/flow", { device_name: "PC", hwid: "hwid-12345" })).data;
    expect((await call("/auth/desktop/authorize", { flow_id: flow.flow_id }, headers)).status).toBe(200);
    expect((await call("/auth/desktop/authorize", { flow_id: flow.flow_id }, headers)).status).toBe(409);
  });

  it("persists bulk session revocation", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "auth-test-"));
    try {
      const file = path.join(dir, "auth.json");
      const store = new AuthStore(file);
      store.createSession({ user_id: "usr_demo_001", refresh_token: "rt", device_label: "", user_agent: "", ip_address: "" });
      store.revokeAllUserSessions("usr_demo_001");
      expect(new AuthStore(file).findSessionByRefreshToken("rt")).toBeUndefined();
      vi.stubEnv("NODE_ENV", "production");
      expect(() => new AuthStore(file)).toThrow(/public dev password/);
    } finally {
      fs.rmSync(dir, { recursive: true });
    }
  });

  it("treats an unset NODE_ENV as production", async () => {
    vi.stubEnv("NODE_ENV", "");
    vi.stubEnv("ADMIN_EMAIL", "");
    expect(isDevMode()).toBe(false);
    for (const value of ["", "short", "erlang_shen_super_secret_change_in_prod_2026"]) {
      vi.stubEnv("JWT_SECRET", value);
      expect(() => requireSecret("JWT_SECRET")).toThrow();
    }
    const { store, call } = setup();
    expect(store.users.size).toBe(0);
    const r = await call("/auth/register/init", { email: "a@example.com", password: "Password@123" });
    expect(r.status).toBe(200);
    expect(r.data).not.toHaveProperty("dev_pin");
  });

  it("creates the first admin from the environment outside dev mode", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
    vi.stubEnv("ADMIN_PASSWORD", "Admin@123456");
    expect(() => new AuthStore(null)).toThrow(/ADMIN_PASSWORD/);
    vi.stubEnv("ADMIN_PASSWORD", "a-long-private-value");
    expect(new AuthStore(null).findByEmail("owner@example.com")?.role).toBe("admin");
  });

  it("reports session state to the gateway only", async () => {
    const { store, call } = setup();
    const { data } = await call("/auth/login", DEMO);
    const [session] = store.sessions.values();
    const body = { session_id: session.id, user_id: data.user.id, role: "user" };
    const internal = { "x-internal-service-secret": requireSecret("INTERNAL_SERVICE_SECRET") };
    const check = async (b: object) => (await call("/internal/sessions/check", b, internal)).data.active;

    expect((await call("/internal/sessions/check", body)).status).toBe(403);
    expect(await check(body)).toBe(true);
    expect(await check({ ...body, role: "admin" })).toBe(false);
    expect(await check({ ...body, user_id: "usr_admin_001" })).toBe(false);
    store.revokeSession(session.id);
    expect(await check(body)).toBe(false);
  });

  it("expires sessions left idle for 30 days", async () => {
    const { store, call } = setup();
    const { data } = await call("/auth/login", DEMO);
    const [session] = store.sessions.values();
    session.last_active_at = new Date(Date.now() - 31 * 86400_000).toISOString();
    expect((await call("/auth/refresh", { refresh_token: data.refresh_token })).status).toBe(401);
    expect((await call("/auth/me", undefined, { Authorization: `Bearer ${data.access_token}` })).status).toBe(401);
  });
});
