import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Db } from "@erlangshen/contracts/db";
import { isDevMode, requireSecret } from "@erlangshen/contracts/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createAuthApp } from "./app.js";
import type { SendPin } from "./mailer.js";
import { AuthStore } from "./store.js";

const DEMO = { email: "demo@erlangshen.app", password: "Demo@123456" };

let db: Db | undefined;

async function setup(sendPin: SendPin | null = null) {
  // Starting an embedded database takes seconds, so tests share one and begin from empty tables
  db ??= (await AuthStore.open()).db;
  await db.query("TRUNCATE users, sessions, pins, desktop_flows");
  const store = await AuthStore.open(db);
  const app = createAuthApp(store, sendPin);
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

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("auth-service security", () => {
  it("discards a PIN after five wrong guesses", async () => {
    const { call } = await setup();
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
    const { call } = await setup();
    for (const email of [DEMO.email, "nobody@example.com"]) {
      for (let i = 0; i < 5; i++) expect((await call("/auth/forgot-password/init", { email })).status).toBe(200);
      expect((await call("/auth/forgot-password/init", { email })).status).toBe(429);
    }
  });

  it("blocks repeated login failures per address, not for the whole account", async () => {
    const { call } = await setup();
    const from = (ip: string) => ({ "x-forwarded-for": ip });
    for (let i = 0; i < 10; i++) {
      expect((await call("/auth/login", { ...DEMO, password: "nope" }, from("1.1.1.1"))).status).toBe(401);
    }
    expect((await call("/auth/login", DEMO, from("1.1.1.1"))).status).toBe(429);
    expect((await call("/auth/login", DEMO, from("2.2.2.2"))).status).toBe(200);
  });

  it("rejects access tokens once their session is revoked", async () => {
    const { store, call } = await setup();
    const { data } = await call("/auth/login", DEMO);
    const headers = { Authorization: `Bearer ${data.access_token}` };
    expect((await call("/auth/me", undefined, headers)).status).toBe(200);
    await store.revokeAllUserSessions(data.user.id);
    expect((await call("/auth/me", undefined, headers)).status).toBe(401);
  });

  it("requires current-email authorization before resending a change PIN", async () => {
    const { call } = await setup();
    const { data } = await call("/auth/login", DEMO);
    const r = await call(
      "/auth/email/change-resend-new",
      { new_email: "new@example.com" },
      { Authorization: `Bearer ${data.access_token}` },
    );
    expect(r.status).toBe(403);
  });

  it("does not approve a desktop flow twice", async () => {
    const { call } = await setup();
    const headers = { Authorization: `Bearer ${(await call("/auth/login", DEMO)).data.access_token}` };
    const flow = (await call("/auth/desktop/flow", { device_name: "PC", hwid: "hwid-12345" })).data;
    expect((await call("/auth/desktop/authorize", { flow_id: flow.flow_id }, headers)).status).toBe(200);
    expect((await call("/auth/desktop/authorize", { flow_id: flow.flow_id }, headers)).status).toBe(409);
  });

  it("keeps accounts and revocations across a restart, without clear-text secrets", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "auth-test-"));
    vi.stubEnv("DEV_DATA_DIR", dir);
    let store = await AuthStore.open();
    try {
      const app = createAuthApp(store, null);
      const post = (route: string, body: object) =>
        app.request(route, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const init = await post("/auth/register/init", { email: "new@example.com", password: "Password@123" });
      const { dev_pin } = (await init.json()) as { dev_pin: string };
      const [pin] = await store.db.query("SELECT * FROM pins");
      expect(JSON.stringify(pin)).not.toMatch(new RegExp(`Password@123|"${dev_pin}"`));
      expect((await post("/auth/register/verify", { email: "new@example.com", pin: dev_pin })).status).toBe(201);
      const session = { user_id: "usr_demo_001", device_label: "", user_agent: "", ip_address: "" };
      await store.createSession({ ...session, refresh_token: "revoked" });
      await store.revokeAllUserSessions("usr_demo_001");
      await store.createSession({ ...session, refresh_token: "live" });

      await store.db.close();
      store = await AuthStore.open();
      expect(await store.findByEmail("new@example.com")).toBeTruthy();
      expect(await store.touchSession("revoked")).toBeUndefined();
      expect(await store.touchSession("live")).toBeTruthy();

      vi.stubEnv("NODE_ENV", "production");
      await expect(AuthStore.open(store.db)).rejects.toThrow(/public dev password/);
    } finally {
      await store.db.close();
      fs.rmSync(dir, { recursive: true });
    }
  }, 30_000);

  it("treats an unset NODE_ENV as production", async () => {
    const { call } = await setup();
    vi.stubEnv("NODE_ENV", "");
    vi.stubEnv("DATABASE_URL", "");
    expect(isDevMode()).toBe(false);
    for (const value of ["", "short", "erlang_shen_super_secret_change_in_prod_2026"]) {
      vi.stubEnv("JWT_SECRET", value);
      expect(() => requireSecret("JWT_SECRET")).toThrow();
    }
    await expect(AuthStore.open()).rejects.toThrow(/DATABASE_URL/);
    // Without a way to deliver the PIN, claiming it was sent would be a lie
    const r = await call("/auth/register/init", { email: "a@example.com", password: "Password@123" });
    expect(r.status).toBe(503);
    expect(r.data).not.toHaveProperty("dev_pin");
  });

  it("emails the PIN and keeps it out of the response outside dev mode", async () => {
    const sent: string[][] = [];
    const { call } = await setup(async (...mail) => void sent.push(mail));
    vi.stubEnv("NODE_ENV", "production");
    const r = await call("/auth/register/init", { email: "a@example.com", password: "Password@123" });
    expect(r.status).toBe(200);
    expect(r.data).not.toHaveProperty("dev_pin");
    expect(sent).toEqual([["a@example.com", "register", expect.stringMatching(/^\d{6}$/)]]);
    expect((await call("/auth/register/verify", { email: "a@example.com", pin: sent[0][2] })).status).toBe(201);
  });

  it("reports a failed email instead of pretending it was sent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { store, call } = await setup(async () => {
      throw new Error("smtp down");
    });
    expect((await call("/auth/register/init", { email: "a@example.com", password: "Password@123" })).status).toBe(503);
    expect(await store.getPin("register", "a@example.com")).toBeUndefined();
  });

  it("creates the first admin from the environment outside dev mode", async () => {
    const { store } = await setup();
    await store.db.query("DELETE FROM users");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_EMAIL", "owner@example.com");
    vi.stubEnv("ADMIN_PASSWORD", "Admin@123456");
    await expect(AuthStore.open(store.db)).rejects.toThrow(/ADMIN_PASSWORD/);
    vi.stubEnv("ADMIN_PASSWORD", "a-long-private-value");
    expect((await (await AuthStore.open(store.db)).findByEmail("owner@example.com"))?.role).toBe("admin");
  });

  it("reports session state to the gateway only", async () => {
    const { store, call } = await setup();
    const { data } = await call("/auth/login", DEMO);
    const [session] = await store.listAllSessions();
    const body = { session_id: session.id, user_id: data.user.id, role: "user" };
    const internal = { "x-internal-service-secret": requireSecret("INTERNAL_SERVICE_SECRET") };
    const check = async (b: object) => (await call("/internal/sessions/check", b, internal)).data.active;

    expect((await call("/internal/sessions/check", body)).status).toBe(403);
    expect(await check(body)).toBe(true);
    expect(await check({ ...body, role: "admin" })).toBe(false);
    expect(await check({ ...body, user_id: "usr_admin_001" })).toBe(false);
    await store.revokeSession(session.id);
    expect(await check(body)).toBe(false);
  });

  it("expires sessions left idle for 30 days", async () => {
    const { store, call } = await setup();
    const { data } = await call("/auth/login", DEMO);
    const [session] = await store.listAllSessions();
    await store.db.query("UPDATE sessions SET last_active_at = now() - interval '31 days' WHERE id = $1", [session.id]);
    expect((await call("/auth/refresh", { refresh_token: data.refresh_token })).status).toBe(401);
    expect((await call("/auth/me", undefined, { Authorization: `Bearer ${data.access_token}` })).status).toBe(401);
  });
});
