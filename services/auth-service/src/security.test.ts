import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Db } from "@erlangshen/contracts/db";
import { isDevMode, requireSecret } from "@erlangshen/contracts/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createAuthApp } from "./app.js";
import type { GoogleIdentity } from "./google.js";
import { AuthStore } from "./store.js";

const DEMO = { email: "demo@erlangshen.app", password: "Demo@123456" };

let db: Db | undefined;

async function setup(google?: GoogleIdentity) {
  // Starting an embedded database takes seconds, so tests share one and begin from empty tables
  db ??= (await AuthStore.open()).db;
  await db.query("TRUNCATE users, sessions, desktop_flows");
  const store = await AuthStore.open(db);
  const app = createAuthApp(store, google ? "client-id" : null, google ? async () => google : null);
  const call = async (route: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await app.request(route, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", "x-internal-registrations": "enabled", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, data: (await res.json()) as Record<string, any> };
  };
  return { store, call };
}

const GOOGLE: GoogleIdentity = { sub: "g-1", email: "New@gmail.com", name: "New", ownsEmail: true };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("auth-service security", () => {
  it("signs the same Google account in to the same user", async () => {
    const { store, call } = await setup(GOOGLE);
    const first = await call("/auth/google", { credential: "t" });
    expect(first.data.user).toMatchObject({ email: "new@gmail.com", display_name: "New", role: "user" });
    expect(first.data.user).not.toHaveProperty("google_sub");
    const second = await call("/auth/google", { credential: "t" });
    expect(second.data.user.id).toBe(first.data.user.id);
    expect(await store.countUsers()).toBe(3);
    // The account has no password, so none may work
    expect((await call("/auth/login", { email: "new@gmail.com", password: "null" })).status).toBe(401);
  });

  it("takes over an existing account only when Google runs the mailbox", async () => {
    const own = await setup({ ...GOOGLE, email: DEMO.email });
    expect((await own.call("/auth/google", { credential: "t" })).data.user.id).toBe("usr_demo_001");
    // Already linked: another Google account with that address must not get in
    const other = createAuthApp(own.store, "client-id", async () => ({ ...GOOGLE, sub: "g-2", email: DEMO.email }));
    const headers = { "Content-Type": "application/json", "x-internal-registrations": "enabled" };
    const post = { method: "POST", headers, body: '{"credential":"t"}' };
    expect((await other.request("/auth/google", post)).status).toBe(409);

    const foreign = await setup({ ...GOOGLE, email: DEMO.email, ownsEmail: false });
    expect((await foreign.call("/auth/google", { credential: "t" })).status).toBe(409);
  });

  it("lets only existing accounts in while sign-ups are closed", async () => {
    const { store, call } = await setup(GOOGLE);
    const closed = { "x-internal-registrations": "" };
    expect((await call("/auth/google", { credential: "t" }, closed)).data.code).toBe("REGISTRATIONS_CLOSED");
    expect(await store.countUsers()).toBe(2);
    await call("/auth/google", { credential: "t" });
    expect((await call("/auth/google", { credential: "t" }, closed)).status).toBe(200);
  });

  it("refuses Google sign-in until it is configured", async () => {
    const { call } = await setup();
    expect((await call("/auth/config")).data).toEqual({ google_client_id: null });
    expect((await call("/auth/google", { credential: "t" })).status).toBe(503);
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

  it("does not approve a desktop flow twice", async () => {
    const { call } = await setup();
    const headers = { Authorization: `Bearer ${(await call("/auth/login", DEMO)).data.access_token}` };
    const flow = (await call("/auth/desktop/flow", { device_name: "PC", hwid: "hwid-12345" })).data;
    expect((await call("/auth/desktop/authorize", { flow_id: flow.flow_id }, headers)).status).toBe(200);
    expect((await call("/auth/desktop/authorize", { flow_id: flow.flow_id }, headers)).status).toBe(409);
  });

  it("keeps accounts and revocations across a restart", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "auth-test-"));
    vi.stubEnv("DEV_DATA_DIR", dir);
    let store = await AuthStore.open();
    try {
      await store.signInWithGoogle(GOOGLE, true);
      const session = { user_id: "usr_demo_001", device_label: "", user_agent: "", ip_address: "" };
      await store.createSession({ ...session, refresh_token: "revoked" });
      await store.revokeAllUserSessions("usr_demo_001");
      await store.createSession({ ...session, refresh_token: "live" });

      await store.db.close();
      store = await AuthStore.open();
      expect(await store.findByEmail("new@gmail.com")).toBeTruthy();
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
    vi.stubEnv("NODE_ENV", "");
    vi.stubEnv("DATABASE_URL", "");
    expect(isDevMode()).toBe(false);
    for (const value of ["", "short", "erlang_shen_super_secret_change_in_prod_2026"]) {
      vi.stubEnv("JWT_SECRET", value);
      expect(() => requireSecret("JWT_SECRET")).toThrow();
    }
    await expect(AuthStore.open()).rejects.toThrow(/DATABASE_URL/);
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

    // The password is optional: the owner can use Google instead
    await store.db.query("DELETE FROM users");
    vi.stubEnv("ADMIN_PASSWORD", "");
    await AuthStore.open(store.db);
    const admin = await store.signInWithGoogle({ ...GOOGLE, email: "owner@example.com" }, true);
    expect(admin.role).toBe("admin");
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
