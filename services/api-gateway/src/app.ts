import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { Hono } from "hono";
import { cors } from "hono/cors";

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

const JWT_SECRET = process.env.JWT_SECRET ?? "erlang_shen_super_secret_change_in_prod_2026";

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

  app.use(
    "*",
    cors({
      origin: (origin) => origin || "*",
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization", "x-refresh-token", "x-poll-token", "Accept-Language"],
      credentials: true,
    }),
  );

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
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    let decoded: { sub: string; role?: string } | null = null;
    try {
      decoded = jwt.verify(token, JWT_SECRET) as { sub: string; role?: string };
    } catch {
      decoded = null;
    }
    if (!decoded || decoded.role !== "admin") {
      return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    }
    const headers = { Authorization: authHeader, "x-user-id": decoded.sub, "x-user-role": "admin" };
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
      if (["host", "content-length", "connection"].includes(k.toLowerCase())) continue;
      forwardHeaders.set(k, v);
    }
    forwardHeaders.set("x-request-id", crypto.randomUUID());

    const authHeader = c.req.header("authorization") ?? "";
    if (authHeader.startsWith("Bearer ")) {
      try {
        const payload = jwt.verify(authHeader.slice(7).trim(), JWT_SECRET) as { sub: string; role?: string };
        forwardHeaders.set("x-user-id", payload.sub);
        forwardHeaders.set("x-user-role", payload.role ?? "user");
      } catch {
        // Downstream service will reject if route requires auth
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
      const resHeaders = new Headers(res.headers);
      resHeaders.delete("content-encoding");
      return new Response(res.body, { status: res.status, headers: resHeaders });
    } catch {
      return c.json({ error: "Upstream microservice unavailable", code: "SERVICE_UNAVAILABLE" }, 503);
    }
  });

  return app;
}
