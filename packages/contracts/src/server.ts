import crypto from "node:crypto";

/**
 * Server-only security helpers shared by the Node microservices.
 * Everything here fails closed: unless a process is explicitly started in dev
 * mode it is treated as production.
 */

const MIN_SECRET_LENGTH = 32;

/** Values that have been published in this repository and must never sign real tokens. */
const DEV_SECRETS = {
  JWT_SECRET: "erlang_shen_super_secret_change_in_prod_2026",
  INTERNAL_SERVICE_SECRET: "erlang_shen_internal_mesh_secret",
} as const;

/** True only for NODE_ENV=development|test or the `--dev` flag used by `npm run dev`. */
export function isDevMode(): boolean {
  const env = process.env.NODE_ENV;
  if (env) return env === "development" || env === "test";
  return process.argv.includes("--dev");
}

export function requireSecret(name: keyof typeof DEV_SECRETS): string {
  const value = process.env[name]?.trim() ?? "";
  if (isDevMode()) return value || DEV_SECRETS[name];
  if (value.length < MIN_SECRET_LENGTH || Object.values<string>(DEV_SECRETS).includes(value)) {
    throw new Error(
      `${name} must be set to a private random value of at least ${MIN_SECRET_LENGTH} characters ` +
        "(or set NODE_ENV=development for local work).",
    );
  }
  return value;
}

/** Dev servers stay on loopback; containers opt in to other interfaces through HOST. */
export function listenHost(): string {
  return process.env.HOST || "127.0.0.1";
}

export function safeEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const digest = (v: string) => crypto.createHash("sha256").update(v).digest();
  return crypto.timingSafeEqual(digest(a), digest(b));
}

/** In-memory fixed-window counter. State is per process, so it assumes a single instance. */
export class RateLimiter {
  private windows = new Map<string, { count: number; resetAt: number }>();
  private nextSweep = 0;

  constructor(
    private limit: number,
    private windowMs: number,
  ) {}

  /** Records one hit and returns false once the key is over its limit. */
  hit(key: string): boolean {
    const now = Date.now();
    this.sweep(now);
    const current = this.windows.get(key);
    if (!current || current.resetAt <= now) {
      this.windows.set(key, { count: 1, resetAt: now + this.windowMs });
      return true;
    }
    current.count += 1;
    return current.count <= this.limit;
  }

  isBlocked(key: string): boolean {
    const current = this.windows.get(key);
    return Boolean(current && current.resetAt > Date.now() && current.count >= this.limit);
  }

  reset(key: string): void {
    this.windows.delete(key);
  }

  private sweep(now: number): void {
    if (now < this.nextSweep) return;
    this.nextSweep = now + this.windowMs;
    for (const [key, w] of this.windows) {
      if (w.resetAt <= now) this.windows.delete(key);
    }
  }
}
