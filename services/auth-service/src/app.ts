import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { Hono, type Context } from "hono";
import { z } from "zod";
import { RateLimiter, requireSecret, safeEqual } from "@erlangshen/contracts/server";
import { createGoogleVerifier, GoogleUnavailableError, type VerifyGoogle } from "./google.js";
import { AuthStore, ConflictError, RegistrationsClosedError, sanitizeWorkspaceMode } from "./store.js";
import type { AuthTokens, UserProfile } from "@erlangshen/contracts";

const JWT_SECRET = requireSecret("JWT_SECRET");
const INTERNAL_SECRET = requireSecret("INTERNAL_SERVICE_SECRET");
const ACCESS_TTL_SEC = 3600;
const QUARTER_HOUR = 15 * 60_000;
// Compared against when the account does not exist, so response time does not reveal it.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString("hex"), 10);

export interface JwtPayload {
  sub: string;
  email: string;
  role: "user" | "admin";
  sid: string;
}

export function signAccessToken(payload: JwtPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: ACCESS_TTL_SEC });
}

export function verifyAccessToken(token: string): JwtPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as JwtPayload;
  } catch {
    return null;
  }
}

export function createAuthApp(
  store: AuthStore,
  googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() || null,
  verifyGoogle: VerifyGoogle | null = googleClientId ? createGoogleVerifier(googleClientId) : null,
) {
  const app = new Hono();
  app.onError((err, c) => {
    if (err instanceof RegistrationsClosedError) {
      return c.json({ error: "New sign-ups are closed at the moment", code: "REGISTRATIONS_CLOSED" }, 403);
    }
    if (err instanceof ConflictError) return c.json({ error: err.message, code: "CONFLICT" }, 409);
    if (err instanceof GoogleUnavailableError) {
      console.error(`[auth-service] ${err.message}`);
      return c.json({ error: "Google sign-in is unavailable, try again later", code: "GOOGLE_UNAVAILABLE" }, 503);
    }
    console.error("[auth-service] request failed:", err);
    return c.json({ error: "Internal error", code: "INTERNAL" }, 500);
  });
  const loginFailures = new RateLimiter(10, QUARTER_HOUR);

  const tooMany = (c: Context) => {
    c.header("Retry-After", "900");
    return c.json({ error: "Too many attempts, try again later", code: "RATE_LIMITED" }, 429);
  };
  async function getAuthUser(c: { req: { header: (name: string) => string | undefined } }) {
    const authHeader = c.req.header("authorization") ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) return null;
    const payload = verifyAccessToken(token);
    if (!payload) return null;
    const user = await store.getUser(payload.sub);
    if (!user) return null;
    if (!(await store.isSessionActive(payload.sid, user.id))) return null;
    return { user, payload };
  }

  async function issueSessionTokens(
    userId: string,
    deviceLabel: string,
    userAgent: string,
    ipAddress: string,
  ): Promise<{ tokens: AuthTokens; user: UserProfile }> {
    const user = (await store.getUser(userId))!;
    const refreshToken = `rt_${crypto.randomBytes(32).toString("hex")}`;
    const session = await store.createSession({
      user_id: user.id,
      refresh_token: refreshToken,
      device_label: deviceLabel,
      user_agent: userAgent,
      ip_address: ipAddress,
    });
    const accessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      sid: session.id,
    });
    return {
      tokens: {
        access_token: accessToken,
        refresh_token: refreshToken,
        token_type: "Bearer",
        expires_in: ACCESS_TTL_SEC,
      },
      user: store.toPublicUser(user),
    };
  }

  app.get("/health", async (c) =>
    c.json({ service: "auth-service", status: "ok", users: await store.countUsers(), time: new Date().toISOString() }),
  );

  // Lets the gateway honour revocation for services that only verify the token signature
  app.post("/internal/sessions/check", async (c) => {
    if (!safeEqual(c.req.header("x-internal-service-secret"), INTERNAL_SECRET)) {
      return c.json({ error: "Internal access only", code: "FORBIDDEN" }, 403);
    }
    const body = z
      .object({ session_id: z.string(), user_id: z.string(), role: z.string() })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid session check", code: "INVALID_INPUT" }, 400);
    const user = await store.getUser(body.data.user_id);
    // A changed role also invalidates the token, so a demoted admin loses access at once
    const active =
      Boolean(user) && user?.role === body.data.role && (await store.isSessionActive(body.data.session_id, body.data.user_id));
    return c.json({ active });
  });

  /** What the sign-in page needs. The client id is public. */
  app.get("/auth/config", (c) => c.json({ google_client_id: verifyGoogle ? googleClientId : null }));

  app.post("/auth/google", async (c) => {
    const body = z
      .object({ credential: z.string().min(1).max(8192), preferred_lang: z.enum(["en", "vi"]).optional() })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Missing Google credential", code: "INVALID_INPUT" }, 400);
    if (!verifyGoogle) {
      return c.json({ error: "Google sign-in is not configured", code: "GOOGLE_NOT_CONFIGURED" }, 503);
    }
    const google = await verifyGoogle(body.data.credential);
    if (!google) return c.json({ error: "Google sign-in was rejected", code: "INVALID_GOOGLE_TOKEN" }, 401);
    // api-gateway reads the admin's switch and strips this header from client requests
    const allowNew = c.req.header("x-internal-registrations") === "enabled";
    const user = await store.signInWithGoogle(google, allowNew, body.data.preferred_lang);
    const issued = await issueSessionTokens(
      user.id,
      "Web Browser",
      c.req.header("user-agent") ?? "unknown",
      c.req.header("x-forwarded-for") ?? "127.0.0.1",
    );
    return c.json({ ...issued.tokens, user: issued.user });
  });

  /** For the first admin and the dev accounts; everyone else signs in with Google. */
  app.post("/auth/login", async (c) => {
    const body = z
      .object({ email: z.string().email(), password: z.string().min(1) })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid credentials", code: "INVALID_INPUT" }, 400);
    // Keyed by address as well, so an attacker cannot lock the owner out of their account
    const attemptKey = `${body.data.email.toLowerCase()}|${c.req.header("x-forwarded-for") ?? "direct"}`;
    if (loginFailures.isBlocked(attemptKey)) return tooMany(c);
    const user = await store.findByEmail(body.data.email);
    const passwordOk = bcrypt.compareSync(body.data.password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !passwordOk) {
      loginFailures.hit(attemptKey);
      return c.json({ error: "Incorrect email or password", code: "INVALID_CREDENTIALS" }, 401);
    }
    loginFailures.reset(attemptKey);
    const issued = await issueSessionTokens(
      user.id,
      "Web Browser",
      c.req.header("user-agent") ?? "unknown",
      c.req.header("x-forwarded-for") ?? "127.0.0.1",
    );
    return c.json({ ...issued.tokens, user: issued.user });
  });

  app.post("/auth/refresh", async (c) => {
    const body = z.object({ refresh_token: z.string().min(1) }).safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Missing refresh_token", code: "INVALID_INPUT" }, 400);
    const session = await store.touchSession(body.data.refresh_token);
    if (!session) return c.json({ error: "Invalid or revoked session", code: "INVALID_SESSION" }, 401);
    const user = await store.getUser(session.user_id);
    if (!user) return c.json({ error: "User not found", code: "NOT_FOUND" }, 404);
    const accessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      sid: session.id,
    });
    return c.json({
      access_token: accessToken,
      refresh_token: body.data.refresh_token,
      token_type: "Bearer",
      expires_in: ACCESS_TTL_SEC,
      user: store.toPublicUser(user),
    });
  });

  app.post("/auth/logout", async (c) => {
    const body = z.object({ refresh_token: z.string().min(1) }).safeParse(await c.req.json().catch(() => null));
    if (body.success) await store.revokeByRefreshToken(body.data.refresh_token);
    return c.json({ ok: true });
  });

  app.get("/auth/me", async (c) => {
    const ctx = await getAuthUser(c);
    if (!ctx) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    return c.json({ user: store.toPublicUser(ctx.user) });
  });

  // Account setup, username & preferences
  app.post("/auth/setup", async (c) => {
    const ctx = await getAuthUser(c);
    if (!ctx) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const body = z
      .object({
        user_name: z.string().min(3).max(32).regex(/^[a-zA-Z0-9_.-]+$/),
        display_name: z.string().min(1).max(80).optional(),
        workspace_mode: z.enum(["personal", "team"]).optional(),
      })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid setup data", code: "INVALID_INPUT" }, 400);
    if (await store.isUsernameTaken(body.data.user_name, ctx.user.id)) {
      return c.json({ error: "Username is already taken", code: "USERNAME_TAKEN" }, 409);
    }
    const updated = (await store.updateUser(ctx.user.id, {
      user_name: body.data.user_name,
      display_name: body.data.display_name ?? body.data.user_name,
      workspace_mode: sanitizeWorkspaceMode(body.data.workspace_mode),
      is_setup_completed: true,
    }))!;
    return c.json({ user: store.toPublicUser(updated) });
  });

  app.get("/auth/username/check", async (c) => {
    const ctx = await getAuthUser(c);
    if (!ctx) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const username = (c.req.query("user_name") ?? "").trim();
    if (username.length < 3) return c.json({ available: false, reason: "too_short" });
    return c.json({ available: !(await store.isUsernameTaken(username, ctx.user.id)) });
  });

  app.post("/auth/username", async (c) => {
    const ctx = await getAuthUser(c);
    if (!ctx) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const body = z
      .object({ user_name: z.string().min(3).max(32) })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid input", code: "INVALID_INPUT" }, 400);
    if (await store.isUsernameTaken(body.data.user_name, ctx.user.id)) {
      return c.json({ error: "Username taken", code: "USERNAME_TAKEN" }, 409);
    }
    const updated = (await store.updateUser(ctx.user.id, { user_name: body.data.user_name }))!;
    return c.json({ user: store.toPublicUser(updated) });
  });

  app.put("/auth/preferences", async (c) => {
    const ctx = await getAuthUser(c);
    if (!ctx) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const body = z
      .object({
        preferred_lang: z.enum(["en", "vi"]).optional(),
        preferred_theme: z.enum(["light", "dark"]).optional(),
        workspace_mode: z.enum(["personal", "team"]).optional(),
      })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid preferences", code: "INVALID_INPUT" }, 400);
    const updated = (await store.updateUser(ctx.user.id, body.data))!;
    return c.json({ user: store.toPublicUser(updated) });
  });

  // Sessions
  app.get("/auth/sessions", async (c) => {
    const ctx = await getAuthUser(c);
    if (!ctx) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const currentRefresh = c.req.header("x-refresh-token");
    return c.json({ items: await store.listUserSessions(ctx.user.id, currentRefresh) });
  });

  app.post("/auth/sessions/revoke", async (c) => {
    const ctx = await getAuthUser(c);
    if (!ctx) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const body = z
      .object({
        session_id: z.string().optional(),
        revoke_others: z.boolean().optional(),
        current_refresh_token: z.string().optional(),
      })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid payload", code: "INVALID_INPUT" }, 400);
    if (body.data.revoke_others) {
      const revoked = await store.revokeAllUserSessions(ctx.user.id, body.data.current_refresh_token);
      return c.json({ revoked_count: revoked });
    }
    if (body.data.session_id) {
      if (!(await store.revokeSession(body.data.session_id, ctx.user.id))) {
        return c.json({ error: "Session not found", code: "NOT_FOUND" }, 404);
      }
      return c.json({ revoked_count: 1 });
    }
    return c.json({ error: "Specify session_id or revoke_others", code: "INVALID_INPUT" }, 400);
  });

  // Desktop Pairing Flow
  app.post("/auth/desktop/flow", async (c) => {
    const body = z
      .object({
        device_name: z.string().min(1).max(100),
        platform: z.enum(["windows", "macos", "linux"]).default("windows"),
        hwid: z.string().min(8).max(128),
      })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid desktop flow request", code: "INVALID_INPUT" }, 400);
    const flow = await store.createDesktopFlow(body.data);
    return c.json(
      {
        flow_id: flow.flow_id,
        poll_token: flow.poll_token,
        expires_at: flow.expires_at,
      },
      201,
    );
  });

  app.get("/auth/desktop/flow/:id", async (c) => {
    const flow = await store.getDesktopFlow(c.req.param("id"));
    if (!flow) return c.json({ error: "Desktop flow not found", code: "NOT_FOUND" }, 404);
    return c.json({ flow });
  });

  app.post("/auth/desktop/authorize", async (c) => {
    const ctx = await getAuthUser(c);
    if (!ctx) return c.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    const body = z
      .object({ flow_id: z.string().min(1), approve: z.boolean().default(true) })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid authorize payload", code: "INVALID_INPUT" }, 400);
    const decided = await store.decideDesktopFlow(body.data.flow_id, ctx.user.id, body.data.approve);
    if (!decided) {
      const flow = await store.getDesktopFlow(body.data.flow_id);
      if (!flow) return c.json({ error: "Desktop flow not found", code: "NOT_FOUND" }, 404);
      if (flow.status === "expired") return c.json({ error: "Desktop flow expired", code: "FLOW_EXPIRED" }, 410);
      return c.json({ error: `Desktop flow already ${flow.status}`, code: "FLOW_NOT_PENDING" }, 409);
    }
    if (!body.data.approve) return c.json({ status: "denied" });
    return c.json({ status: "authorized", flow_id: decided.flow_id, device_name: decided.device_name });
  });

  app.get("/auth/desktop/flow/:id/status", async (c) => {
    const pollToken = c.req.query("poll_token") ?? c.req.header("x-poll-token") ?? "";
    const flow = await store.pollDesktopFlow(c.req.param("id"), pollToken);
    if (!flow) return c.json({ error: "Invalid flow or poll_token", code: "UNAUTHORIZED" }, 401);
    // Tokens are created at pickup, so they are never stored and only one poll receives them
    if (flow.status === "authorized" && flow.user_id && (await store.claimDesktopFlow(flow.flow_id))) {
      const issued = await issueSessionTokens(
        flow.user_id,
        `Desktop: ${flow.device_name} (${flow.platform})`,
        `ErlangShenDesktop/${flow.platform}`,
        c.req.header("x-forwarded-for") ?? "127.0.0.1",
      );
      return c.json({
        status: "authorized",
        access_token: issued.tokens.access_token,
        refresh_token: issued.tokens.refresh_token,
        user: issued.user,
      });
    }
    return c.json({ status: flow.status });
  });

  // Admin endpoints
  async function requireAdmin(c: { req: { header: (name: string) => string | undefined } }) {
    const ctx = await getAuthUser(c);
    if (!ctx || ctx.user.role !== "admin") return null;
    return ctx;
  }

  app.get("/admin/users", async (c) => {
    if (!(await requireAdmin(c))) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const items = await store.listUsers(c.req.query("q") ?? "");
    return c.json({ items, total: items.length });
  });

  app.get("/admin/users/:id", async (c) => {
    if (!(await requireAdmin(c))) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const user = await store.getUser(c.req.param("id"));
    if (!user) return c.json({ error: "User not found", code: "NOT_FOUND" }, 404);
    return c.json({ user: store.toPublicUser(user), sessions: await store.listUserSessions(user.id) });
  });

  app.patch("/admin/users/:id", async (c) => {
    if (!(await requireAdmin(c))) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const body = z
      .object({
        role: z.enum(["user", "admin"]).optional(),
        display_name: z.string().max(80).optional(),
        workspace_mode: z.enum(["personal", "team"]).optional(),
      })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Invalid patch", code: "INVALID_INPUT" }, 400);
    const updated = await store.updateUser(c.req.param("id"), body.data);
    if (!updated) return c.json({ error: "User not found", code: "NOT_FOUND" }, 404);
    return c.json({ user: store.toPublicUser(updated) });
  });

  app.post("/admin/users/:id/sessions/revoke-all", async (c) => {
    if (!(await requireAdmin(c))) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const revoked = await store.revokeAllUserSessions(c.req.param("id"));
    return c.json({ revoked_count: revoked });
  });

  app.get("/admin/sessions", async (c) => {
    if (!(await requireAdmin(c))) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const items = await store.listAllSessions();
    return c.json({ items, total: items.length });
  });

  app.post("/admin/sessions/:id/revoke", async (c) => {
    if (!(await requireAdmin(c))) return c.json({ error: "Admin access required", code: "FORBIDDEN" }, 403);
    const ok = await store.revokeSession(c.req.param("id"));
    if (!ok) return c.json({ error: "Session not found", code: "NOT_FOUND" }, 404);
    return c.json({ ok: true });
  });

  return app;
}
