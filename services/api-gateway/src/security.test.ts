import jwt from "jsonwebtoken";
import { requireSecret } from "@erlangshen/contracts/server";
import { describe, expect, it } from "vitest";
import { createGatewayApp } from "./app.js";

const upstreams = { auth: "http://auth", license: "http://license", catalog: "http://catalog", ai: "http://ai" };
const token = jwt.sign({ sub: "usr_real", role: "user", sid: "ses_1" }, requireSecret("JWT_SECRET"));
const SPOOF = {
  "X-User-Id": "attacker",
  "x-user-role": "admin",
  "x-internal-service-secret": "guess",
  "x-forwarded-for": "1.2.3.4",
};

const OPEN = { maintenance_mode: false, registrations_enabled: true, desktop_login_enabled: true, feedback_enabled: true };

function setup(
  sessionCheck: () => Response = () => Response.json({ active: true }),
  system: () => Response = () => Response.json(OPEN),
) {
  const seen: Headers[] = [];
  const checks: unknown[] = [];
  const fetcher = (async (url: string, init?: RequestInit) => {
    if (url === "http://auth/internal/sessions/check") {
      expect(new Headers(init?.headers).get("x-internal-service-secret")).toBe(requireSecret("INTERNAL_SERVICE_SECRET"));
      checks.push(JSON.parse(String(init?.body)));
      return sessionCheck();
    }
    // The gateway's own policy lookup, as opposed to a proxied request
    if (url === "http://catalog/public/system" && !init?.headers) return system();
    seen.push(new Headers(init?.headers));
    return Response.json({ ok: true });
  }) as unknown as typeof fetch;
  return { app: createGatewayApp(upstreams, fetcher), seen, checks };
}

describe("api-gateway security", () => {
  it("strips identity and trust headers supplied by the client", async () => {
    const { app, seen } = setup();
    for (const path of ["/admin/devices", "/ai/presets"]) {
      await app.request(`/api/v1${path}`, { headers: SPOOF });
      const sent = seen.pop()!;
      for (const h of ["x-user-id", "x-user-role", "x-internal-service-secret"]) expect(sent.get(h)).toBeNull();
      expect(sent.get("x-forwarded-for")).not.toContain("1.2.3.4");
    }
  });

  it("vouches for the token's user to the AI gateway only", async () => {
    const { app, seen } = setup();
    const headers = { ...SPOOF, Authorization: `Bearer ${token}` };
    await app.request("/api/v1/ai/script/generate", { method: "POST", headers, body: "{}" });
    expect(seen[0].get("x-user-id")).toBe("usr_real");
    expect(seen[0].get("x-internal-service-secret")).toBe(requireSecret("INTERNAL_SERVICE_SECRET"));

    await app.request("/api/v1/auth/checkout/orders/x/confirm", { method: "POST", headers });
    expect(seen[1].get("x-internal-service-secret")).toBeNull();
    expect(seen[1].get("authorization")).toBe(`Bearer ${token}`);
  });

  it("only allows known browser origins", async () => {
    const { app } = setup();
    const origin = async (o: string) =>
      (await app.request("/api/v1/public/system", { headers: { Origin: o } })).headers.get("access-control-allow-origin");
    expect(await origin("http://localhost:3000")).toBe("http://localhost:3000");
    expect(await origin("https://evil.example")).toBeNull();
  });

  it("rate limits credential routes without blocking the rest", async () => {
    const { app } = setup();
    const statuses: number[] = [];
    for (let i = 0; i < 31; i++) statuses.push((await app.request("/api/v1/auth/login", { method: "POST" })).status);
    expect(statuses.slice(0, 30).every((s) => s === 200)).toBe(true);
    expect(statuses[30]).toBe(429);
    expect((await app.request("/api/v1/public/system")).status).toBe(200);
  });

  it("rejects oversized bodies", async () => {
    const { app, seen } = setup();
    const res = await app.request("/api/v1/feedback", { method: "POST", body: "x".repeat(4 * 1024 * 1024 + 1) });
    expect(res.status).toBe(413);
    expect(seen).toHaveLength(0);
  });

  it("treats a revoked session as anonymous and fails closed when it cannot check", async () => {
    const headers = { Authorization: `Bearer ${token}` };
    const revoked = setup(() => Response.json({ active: false }));
    await revoked.app.request("/api/v1/ai/script/generate", { method: "POST", headers, body: "{}" });
    expect(revoked.checks).toEqual([{ session_id: "ses_1", user_id: "usr_real", role: "user" }]);
    for (const h of ["authorization", "x-user-id", "x-internal-service-secret"]) expect(revoked.seen[0].get(h)).toBeNull();

    const down = setup(() => new Response(null, { status: 500 }));
    expect((await down.app.request("/api/v1/auth/devices", { headers })).status).toBe(503);
    expect(down.seen).toHaveLength(0);
  });

  it("lets only admins work during maintenance", async () => {
    const { app } = setup(undefined, () => Response.json({ ...OPEN, maintenance_mode: true }));
    const admin = jwt.sign({ sub: "usr_admin", role: "admin", sid: "ses_2" }, requireSecret("JWT_SECRET"));
    const status = async (path: string, bearer?: string) =>
      (await app.request(`/api/v1${path}`, { headers: bearer ? { Authorization: `Bearer ${bearer}` } : {} })).status;
    expect(await status("/auth/entitlements", token)).toBe(503);
    expect(await status("/ai/presets")).toBe(503);
    expect(await status("/auth/entitlements", admin)).toBe(200);
    expect(await status("/public/system")).toBe(200);
    expect(await status("/auth/me", token)).toBe(200);
  });

  it("enforces the admin's switches, and allows no sign-ups when they are unknown", async () => {
    const post = (app: ReturnType<typeof setup>["app"], path: string) =>
      app.request(`/api/v1${path}`, { method: "POST", headers: { "x-internal-registrations": "enabled" }, body: "{}" });
    const open = setup();
    await post(open.app, "/auth/google");
    expect(open.seen[0].get("x-internal-registrations")).toBe("enabled");

    const off = { ...OPEN, registrations_enabled: false, desktop_login_enabled: false, feedback_enabled: false };
    const closed = setup(undefined, () => Response.json(off));
    expect((await post(closed.app, "/auth/desktop/flow")).status).toBe(403);
    expect((await post(closed.app, "/feedback")).status).toBe(403);
    const unknown = setup(undefined, () => new Response(null, { status: 500 }));
    for (const { app, seen } of [closed, unknown]) {
      await post(app, "/auth/google");
      expect(seen[0].get("x-internal-registrations")).toBeNull();
    }
  });

  it("limits anonymous writes", async () => {
    const { app } = setup();
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await app.request("/api/v1/feedback", { method: "POST" })).status);
    expect(statuses.filter((s) => s === 429)).toHaveLength(1);
  });
});
