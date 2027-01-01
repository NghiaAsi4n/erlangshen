import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { Hono, type Context } from "hono";
import { getConnInfo } from "@hono/node-server/conninfo";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import type { PublicSystemInfo } from "@erlangshen/contracts";
import { RateLimiter, requireSecret } from "@erlangshen/contracts/server";

export interface GatewayUpstreams {
  auth: string;
  license: string;
  catalog: string;
  ai: string;
}

const DEFAULT_UPSTREAMS: GatewayUpstreams = {
  auth: process.env.AUTH_SERVICE_URL ?? "http://localhost:8081",
  license: process.env.LICENSE_SERVICE_URL ?? "http://localhost:8082",
  catalog: process.env.CATALOG_SERVICE_URL ?? "http://localhost:8083",
  ai: process.env.AI_GATEWAY_URL ?? "http://localhost:8084",
};

const JWT_SECRET = requireSecret("JWT_SECRET");

const INTERNAL_SECRET = requireSecret("INTERNAL_SERVICE_SECRET");
const MAX_BODY_BYTES = 4 * 1024 * 1024; // feedback attachments are capped at ~3 MB downstream
const MINUTE = 60_000;

const DEFAULT_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:1420",
  "tauri://localhost",
  "http://tauri.localhost",
  "https://tauri.localhost",
];

function allowedOrigins(): string[] {
  const configured = (process.env.CORS_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean);
  return configured.length > 0 ? configured : DEFAULT_ORIGINS;
}

/** Headers that carry identity or trust between services; clients may never set them. */
function isReservedHeader(name: string): boolean {
  return (
    name.startsWith("x-user-") ||
    name.startsWith("x-internal-") ||
    ["host", "content-length", "connection", "x-forwarded-for", "x-real-ip", "forwarded"].includes(name)
  );
}

/** Socket address, or the hop appended by our own reverse proxy when TRUST_PROXY=true. */
function clientIp(c: Context): string {
  if (process.env.TRUST_PROXY === "true") {
    const lastHop = c.req.header("x-forwarded-for")?.split(",").pop()?.trim();
    if (lastHop) return lastHop;
  }
  try {
    return getConnInfo(c).remote.address ?? "unknown";
  } catch {
    return "unknown"; // no socket, e.g. app.request() in tests
  }
}

const CREDENTIAL_ROUTES = /^\/auth\/(login|google|username|desktop\/flow)(\/|$)/;
const ANONYMOUS_WRITE_ROUTES = /^\/(feedback|public)(\/|$)/;

/** Still answered during maintenance: signing in, so an admin can end it, and the public status. */
const MAINTENANCE_ROUTES = /^\/(public|locale|admin|auth\/(login|google|config|refresh|logout|me))(\/|$)/;
const POLICY_TTL_MS = 10_000;

type Policy = Pick<
  PublicSystemInfo,
  "maintenance_mode" | "registrations_enabled" | "desktop_login_enabled" | "feedback_enabled"
>;
/** Until catalog-service has answered once: existing users can work, but nobody new gets an account. */
const UNKNOWN_POLICY: Policy = {
  maintenance_mode: false,
  registrations_enabled: false,
  desktop_login_enabled: true,
  feedback_enabled: true,
};

interface TokenClaims {
  sub: string;
  role?: string;
  sid?: string;
}

export function resolveUpstream(subPath: string, upstreams: GatewayUpstreams): string | null {
  if (subPath.startsWith("/internal/")) {
    return null;
  }
  if (
    subPath.startsWith("/auth/devices") ||
    subPath.startsWith("/auth/subscription") ||
    subPath.startsWith("/auth/entitlements") ||
    subPath.startsWith("/auth/checkout") ||
    subPath.startsWith("/admin/devices") ||
    subPath.startsWith("/admin/orders") ||
    subPath.startsWith("/admin/telemetry") ||
    /^\/admin\/users\/[^/]+\/subscription$/.test(subPath)
  ) {
    return upstreams.license;
  }
  if (
    subPath.startsWith("/auth/") ||
    subPath.startsWith("/admin/users") ||
    subPath.startsWith("/admin/sessions")
  ) {
    return upstreams.auth;
  }
  if (
    subPath.startsWith("/public/") ||
    subPath.startsWith("/locale/") ||
    subPath.startsWith("/feedback") ||
    subPath.startsWith("/admin/releases") ||
    subPath.startsWith("/admin/feedback") ||
    subPath.startsWith("/admin/contacts") ||
    subPath.startsWith("/admin/system-config")
  ) {
    return upstreams.catalog;
  }
  if (subPath.startsWith("/ai/")) {
    return upstreams.ai;
  }
  return null;
}

export function createGatewayApp(upstreams: GatewayUpstreams = DEFAULT_UPSTREAMS, fetcher: typeof fetch = fetch) {
  const app = new Hono();
  const origins = allowedOrigins();
  const limits = {
    all: new RateLimiter(600, MINUTE),
    credentials: new RateLimiter(30, MINUTE),
    ai: new RateLimiter(30, MINUTE),
    anonymousWrites: new RateLimiter(10, MINUTE),
  };

  /** Verified claims, null for an invalid or revoked token; throws if auth-service cannot answer. */
  async function activeClaims(authHeader: string): Promise<TokenClaims | null> {
    if (!authHeader.startsWith("Bearer ")) return null;
    let claims: TokenClaims;
    try {
      claims = jwt.verify(authHeader.slice(7).trim(), JWT_SECRET) as TokenClaims;
    } catch {
      return null;
    }
    const res = await fetcher(`${upstreams.auth}/internal/sessions/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-service-secret": INTERNAL_SECRET },
      body: JSON.stringify({ session_id: claims.sid ?? "", user_id: claims.sub, role: claims.role ?? "user" }),
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) throw new Error(`Session check failed with HTTP ${res.status}`);
    return ((await res.json()) as { active?: boolean }).active === true ? claims : null;
  }

  let policy = UNKNOWN_POLICY;
  let policyExpires = 0;
  let policyRequest: Promise<void> | null = null;

  /** The admin's switches, a few seconds old at most. Keeps the last known ones while catalog-service is down. */
  async function currentPolicy(): Promise<Policy> {
    if (Date.now() >= policyExpires) {
      policyRequest ??= (async () => {
        try {
          const res = await fetcher(`${upstreams.catalog}/public/system`, { signal: AbortSignal.timeout(2500) });
          if (res.ok) policy = (await res.json()) as PublicSystemInfo;
        } catch {
          // keep the last known policy
        }
        policyExpires = Date.now() + POLICY_TTL_MS;
      })().finally(() => (policyRequest = null));
      await policyRequest;
    }
    return policy;
  }

  const sessionCheckDown = (c: Context) =>
    c.json({ error: "Could not verify your session, try again shortly", code: "SERVICE_UNAVAILABLE" }, 503);

  app.use(
    "*",
    cors({
      origin: origins,
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization", "x-refresh-token", "x-poll-token", "Accept-Language"],
    }),
  );

  app.use("/api/v1/*", async (c, next) => {
    const ip = clientIp(c);
    const subPath = c.req.path.replace(/^\/api\/v1/, "");
    const isWrite = c.req.method === "POST";
    const allowed =
      limits.all.hit(ip) &&
      (!(isWrite && CREDENTIAL_ROUTES.test(subPath)) || limits.credentials.hit(ip)) &&
      (!(isWrite && subPath.startsWith("/ai/")) || limits.ai.hit(ip)) &&
      (!(isWrite && ANONYMOUS_WRITE_ROUTES.test(subPath)) || limits.anonymousWrites.hit(ip));
    if (!allowed) {
      c.header("Retry-After", "60");
      return c.json({ error: "Too many requests, try again shortly", code: "RATE_LIMITED" }, 429);
    }
    await next();
  });

  app.use(
    "/api/v1/*",
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: (c) => c.json({ error: "Request body too large", code: "PAYLOAD_TOO_LARGE" }, 413),
    }),
  );

  app.use("/api/v1/*", async (c, next) => {
    const subPath = c.req.path.replace(/^\/api\/v1/, "");
    const rules = await currentPolicy();
    if (rules.maintenance_mode && !MAINTENANCE_ROUTES.test(subPath)) {
      const claims = await activeClaims(c.req.header("authorization") ?? "").catch(() => null);
      if (claims?.role !== "admin") {
        return c.json({ error: "Erlang Shen is under maintenance, please come back later", code: "MAINTENANCE" }, 503);
      }
    }
    if (c.req.method === "POST" && !rules.desktop_login_enabled && subPath === "/auth/desktop/flow") {
      return c.json({ error: "Desktop sign-in is turned off at the moment", code: "DESKTOP_LOGIN_DISABLED" }, 403);
    }
    if (c.req.method === "POST" && !rules.feedback_enabled && subPath === "/feedback") {
      return c.json({ error: "Feedback is closed at the moment", code: "FEEDBACK_DISABLED" }, 403);
    }
    await next();
  });

  app.get("/health", async (c) => {
    const checks = await Promise.all(
      Object.entries(upstreams).map(async ([name, url]) => {
        try {
          const r = await fetcher(`${url}/health`, { signal: AbortSignal.timeout(2500) });
          return [name, r.ok ? "ok" : `http_${r.status}`];
        } catch {
          return [name, "unreachable"];
        }
      }),
    );
    return c.json({
      service: "api-gateway",
      status: "ok",
      upstreams: Object.fromEntries(checks),
      time: new Date().toISOString(),
    });
  });

  // Aggregated admin overview across microservices
  app.get("/api/v1/admin/overview", async (c) => {
    const authHeader = c.req.header("authorization") ?? "";
    let decoded: TokenClaims | null;
    try {
      decoded = await activeClaims(authHeader);
    } catch {
      return sessionCheckDown(c);
    }
    if (!decoded || decoded.role !== "admin") {
      return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    }
    const headers = { Authorization: authHeader };
    const [users, devices, activity, releases, orders, contacts] = await Promise.all([
      fetcher(`${upstreams.auth}/admin/users`, { headers }).then((r) => r.json()).catch(() => ({ total: 0 })),
      fetcher(`${upstreams.license}/admin/devices`, { headers }).then((r) => r.json()).catch(() => ({ items: [] })),
      fetcher(`${upstreams.license}/admin/telemetry/activity`, { headers }).then((r) => r.json()).catch(() => ({})),
      fetcher(`${upstreams.catalog}/admin/releases`, { headers }).then((r) => r.json()).catch(() => ({ items: [] })),
      fetcher(`${upstreams.license}/admin/orders`, { headers }).then((r) => r.json()).catch(() => ({ items: [] })),
      fetcher(`${upstreams.catalog}/admin/contacts`, { headers }).then((r) => r.json()).catch(() => ({ items: [] })),
    ]);
    const orderItems = (orders as { items?: Array<{ status?: string }> }).items ?? [];
    const contactItems = (contacts as { items?: Array<{ status?: string }> }).items ?? [];
    return c.json({
      total_users: (users as { total?: number }).total ?? 0,
      total_devices: ((devices as { items?: unknown[] }).items ?? []).length,
      total_releases: ((releases as { items?: unknown[] }).items ?? []).length,
      orders_pending: orderItems.filter((o) => o.status === "pending").length,
      contacts_open: contactItems.filter((x) => x.status === "open").length,
      telemetry: activity,
    });
  });

  app.all("/api/v1/*", async (c) => {
    const url = new URL(c.req.url);
    const subPath = url.pathname.replace(/^\/api\/v1/, "") || "/";
    const upstream = resolveUpstream(subPath, upstreams);
    if (!upstream) {
      return c.json({ error: `Unknown API route: ${subPath}`, code: "NOT_FOUND" }, 404);
    }

    const forwardHeaders = new Headers();
    for (const [k, v] of c.req.raw.headers.entries()) {
      if (isReservedHeader(k.toLowerCase())) continue;
      forwardHeaders.set(k, v);
    }
    forwardHeaders.set("x-request-id", crypto.randomUUID());
    forwardHeaders.set("x-forwarded-for", clientIp(c));

    if (subPath === "/auth/google" && (await currentPolicy()).registrations_enabled) {
      forwardHeaders.set("x-internal-registrations", "enabled");
    }

    const authHeader = c.req.header("authorization") ?? "";
    // auth-service checks sessions itself; the others only see tokens that are still active
    if (authHeader && upstream !== upstreams.auth) {
      let claims: TokenClaims | null;
      try {
        claims = await activeClaims(authHeader);
      } catch {
        return sessionCheckDown(c);
      }
      if (!claims) {
        forwardHeaders.delete("authorization"); // continue as anonymous
      } else if (upstream === upstreams.ai) {
        // Only the AI gateway cannot verify JWTs itself, so it gets a vouched-for user id.
        // The secret must not reach other services: they treat it as service-level access.
        forwardHeaders.set("x-user-id", claims.sub);
        forwardHeaders.set("x-internal-service-secret", INTERNAL_SECRET);
      }
    }

    const targetUrl = `${upstream}${subPath}${url.search}`;
    const hasBody = !["GET", "HEAD"].includes(c.req.method);
    const body = hasBody ? await c.req.arrayBuffer() : undefined;

    try {
      const res = await fetcher(targetUrl, {
        method: c.req.method,
        headers: forwardHeaders,
        body,
      });
      if (subPath === "/admin/system-config" && res.ok) policyExpires = 0; // takes effect at once
      const resHeaders = new Headers(res.headers);
      resHeaders.delete("content-encoding");
      return new Response(res.body, { status: res.status, headers: resHeaders });
    } catch {
      return c.json({ error: "Upstream microservice unavailable", code: "SERVICE_UNAVAILABLE" }, 503);
    }
  });

  return app;
}
