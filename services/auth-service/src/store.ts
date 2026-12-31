import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { openDb, type Db } from "@erlangshen/contracts/db";
import { isDevMode, requireSecret, safeEqual } from "@erlangshen/contracts/server";
import type {
  AuthSession,
  DesktopAuthFlow,
  LangCode,
  ThemeMode,
  UserProfile,
  UserRole,
  WorkspaceMode,
} from "@erlangshen/contracts";

const PIN_KEY = requireSecret("JWT_SECRET");
const MAX_PIN_ATTEMPTS = 5;

const MIGRATIONS = [
  `CREATE TABLE users (
     id text PRIMARY KEY,
     email text NOT NULL UNIQUE,
     user_name text,
     display_name text,
     role text NOT NULL,
     is_setup_completed boolean NOT NULL,
     workspace_mode text,
     preferred_lang text NOT NULL,
     preferred_theme text NOT NULL,
     password_hash text NOT NULL,
     created_at timestamptz NOT NULL DEFAULT now(),
     updated_at timestamptz NOT NULL DEFAULT now()
   );
   CREATE UNIQUE INDEX users_user_name_key ON users (lower(user_name));
   CREATE TABLE sessions (
     id text PRIMARY KEY,
     user_id text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
     device_label text NOT NULL,
     user_agent text NOT NULL,
     ip_address text NOT NULL,
     refresh_token_hash text NOT NULL UNIQUE,
     created_at timestamptz NOT NULL DEFAULT now(),
     last_active_at timestamptz NOT NULL DEFAULT now(),
     revoked_at timestamptz
   );
   CREATE INDEX sessions_user_id_idx ON sessions (user_id);
   CREATE TABLE pins (
     purpose text NOT NULL,
     email text NOT NULL,
     code_hash text NOT NULL,
     payload jsonb NOT NULL,
     verified boolean NOT NULL DEFAULT false,
     failed_attempts int NOT NULL DEFAULT 0,
     expires_at timestamptz NOT NULL,
     PRIMARY KEY (purpose, email)
   );
   CREATE TABLE desktop_flows (
     flow_id text PRIMARY KEY,
     poll_token_hash text NOT NULL,
     device_name text NOT NULL,
     platform text NOT NULL,
     hwid text NOT NULL,
     status text NOT NULL DEFAULT 'pending',
     user_id text REFERENCES users (id) ON DELETE CASCADE,
     claimed boolean NOT NULL DEFAULT false,
     created_at timestamptz NOT NULL DEFAULT now(),
     expires_at timestamptz NOT NULL
   );`,
];

/** Published in the README for local work; rejected outside dev mode. */
const DEV_ACCOUNTS = [
  { id: "usr_admin_001", email: "admin@erlangshen.app", password: "Admin@123456", role: "admin", user_name: "erlangshen_admin", display_name: "Erlang Shen Admin", workspace_mode: "team" },
  { id: "usr_demo_001", email: "demo@erlangshen.app", password: "Demo@123456", role: "user", user_name: "creator_demo", display_name: "Demo Filmmaker", workspace_mode: "personal" },
] as const;

/** Revoked sessions and sessions unused for 30 days are both dead. */
const LIVE = "revoked_at IS NULL AND last_active_at > now() - interval '30 days'";
const PUBLIC_SESSION = "id, user_id, device_label, user_agent, ip_address, created_at, last_active_at, revoked_at";
/** A pending flow past its deadline reads as expired without needing a write. */
const FLOW = `flow_id, device_name, platform, hwid, user_id, created_at, expires_at,
  CASE WHEN status = 'pending' AND expires_at < now() THEN 'expired' ELSE status END AS status`;

export interface StoredUser extends UserProfile {
  password_hash: string;
}

export type PinPurpose = "register" | "forgot_password" | "change_email_current" | "change_email_new";

export interface PinChallenge {
  purpose: PinPurpose;
  email: string;
  payload: Record<string, unknown>;
  verified: boolean;
}

const USER_PATCH_COLUMNS = [
  "email",
  "user_name",
  "display_name",
  "role",
  "is_setup_completed",
  "workspace_mode",
  "preferred_lang",
  "preferred_theme",
  "password_hash",
] as const;
type UserPatch = Partial<Pick<StoredUser, (typeof USER_PATCH_COLUMNS)[number]>>;

/** The email or username was taken between the check and the write. */
export class ConflictError extends Error {}

const normalize = (email: string) => email.trim().toLowerCase();
const newId = (prefix: string, bytes = 6) => `${prefix}_${crypto.randomBytes(bytes).toString("hex")}`;
/** Keyed, because a plain hash of six digits can be reversed by trying them all. */
const hashPin = (purpose: string, email: string, code: string) =>
  crypto.createHmac("sha256", PIN_KEY).update(`${purpose}:${email}:${code}`).digest("hex");

export class AuthStore {
  private constructor(readonly db: Db) {}

  static async open(db?: Db): Promise<AuthStore> {
    const store = new AuthStore(db ?? (await openDb({ schema: "auth_db", migrations: MIGRATIONS })));
    if (isDevMode()) await store.seedDevAccounts();
    else await store.prepareProduction();
    return store;
  }

  private async seedDevAccounts() {
    if ((await this.countUsers()) > 0) return;
    for (const { password, ...u } of DEV_ACCOUNTS) {
      await this.db.query(
        `INSERT INTO users (id, email, user_name, display_name, role, is_setup_completed, workspace_mode,
           preferred_lang, preferred_theme, password_hash)
         VALUES ($1, $2, $3, $4, $5, true, $6, 'vi', 'dark', $7) ON CONFLICT DO NOTHING`,
        [u.id, u.email, u.user_name, u.display_name, u.role, u.workspace_mode, bcrypt.hashSync(password, 10)],
      );
    }
  }

  private async prepareProduction() {
    // A database first used in dev mode must not carry its public passwords into production
    for (const { id, password } of DEV_ACCOUNTS) {
      const user = await this.getUser(id);
      if (user && bcrypt.compareSync(password, user.password_hash)) {
        throw new Error(`${user.email} still uses its public dev password; use a fresh database outside dev mode.`);
      }
    }
    const email = process.env.ADMIN_EMAIL?.trim();
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password || (await this.countUsers()) > 0) return;
    if (password.length < 12 || DEV_ACCOUNTS.some((a) => a.password === password)) {
      throw new Error("ADMIN_PASSWORD must be a private value of at least 12 characters.");
    }
    await this.createUser({ email, password_hash: bcrypt.hashSync(password, 10), role: "admin" });
  }

  // Users

  toPublicUser(u: StoredUser): UserProfile {
    const { password_hash: _ph, ...rest } = u;
    return rest;
  }

  async countUsers(): Promise<number> {
    return (await this.db.query<{ n: number }>("SELECT count(*)::int AS n FROM users"))[0].n;
  }

  async listUsers(search = ""): Promise<UserProfile[]> {
    const rows = await this.db.query<StoredUser>(
      `SELECT * FROM users WHERE $1 = '' OR strpos(email, $1) > 0 OR strpos(lower(user_name), $1) > 0
       ORDER BY created_at, id`,
      [search.toLowerCase()],
    );
    return rows.map((u) => this.toPublicUser(u));
  }

  async getUser(id: string): Promise<StoredUser | undefined> {
    return (await this.db.query<StoredUser>("SELECT * FROM users WHERE id = $1", [id]))[0];
  }

  async findByEmail(email: string): Promise<StoredUser | undefined> {
    return (await this.db.query<StoredUser>("SELECT * FROM users WHERE email = $1", [normalize(email)]))[0];
  }

  async isUsernameTaken(username: string, excludeUserId: string): Promise<boolean> {
    const rows = await this.db.query("SELECT 1 FROM users WHERE lower(user_name) = lower($1) AND id <> $2", [
      username.trim(),
      excludeUserId,
    ]);
    return rows.length > 0;
  }

  async createUser(params: {
    email: string;
    password_hash: string;
    preferred_lang?: LangCode;
    preferred_theme?: ThemeMode;
    role?: UserRole;
  }): Promise<StoredUser> {
    const [user] = await this.db.query<StoredUser>(
      `INSERT INTO users (id, email, role, is_setup_completed, preferred_lang, preferred_theme, password_hash)
       VALUES ($1, $2, $3, false, $4, $5, $6) ON CONFLICT DO NOTHING RETURNING *`,
      [
        newId("usr"),
        normalize(params.email),
        params.role ?? "user",
        params.preferred_lang ?? "vi",
        params.preferred_theme ?? "dark",
        params.password_hash,
      ],
    );
    if (!user) throw new ConflictError("Email is already registered");
    return user;
  }

  async updateUser(id: string, patch: UserPatch): Promise<StoredUser | undefined> {
    const columns = USER_PATCH_COLUMNS.filter((k) => patch[k] !== undefined);
    const values = columns.map((k) => (k === "email" ? normalize(patch.email!) : patch[k]));
    const assignments = [...columns.map((k, i) => `${k} = $${i + 2}`), "updated_at = now()"].join(", ");
    try {
      return (
        await this.db.query<StoredUser>(`UPDATE users SET ${assignments} WHERE id = $1 RETURNING *`, [id, ...values])
      )[0];
    } catch (err) {
      if ((err as { code?: string }).code === "23505") throw new ConflictError("Email or username is already taken");
      throw err;
    }
  }

  // PINs

  /** Replaces any earlier challenge and returns the code, which is not stored in clear. */
  async createPin(purpose: PinPurpose, rawEmail: string, payload: Record<string, unknown> = {}): Promise<string> {
    const email = normalize(rawEmail);
    const code = String(crypto.randomInt(100000, 1000000));
    await this.db.query("DELETE FROM pins WHERE expires_at < now()");
    await this.db.query(
      `INSERT INTO pins (purpose, email, code_hash, payload, expires_at)
       VALUES ($1, $2, $3, $4::jsonb, now() + interval '10 minutes')
       ON CONFLICT (purpose, email) DO UPDATE SET code_hash = excluded.code_hash, payload = excluded.payload,
         verified = false, failed_attempts = 0, expires_at = excluded.expires_at`,
      [purpose, email, hashPin(purpose, email, code), JSON.stringify(payload)],
    );
    return code;
  }

  async getPin(purpose: PinPurpose, email: string): Promise<PinChallenge | undefined> {
    const rows = await this.db.query<PinChallenge>(
      "SELECT purpose, email, payload, verified FROM pins WHERE purpose = $1 AND email = $2 AND expires_at > now()",
      [purpose, normalize(email)],
    );
    return rows[0];
  }

  /** Returns the challenge when the code matches; discards it after too many wrong guesses. */
  async checkPin(purpose: PinPurpose, rawEmail: string, code: string): Promise<PinChallenge | undefined> {
    const email = normalize(rawEmail);
    return this.db.tx(async (sql) => {
      // Row lock, so parallel guesses cannot exceed the attempt limit
      const [pin] = await sql.query<PinChallenge & { code_hash: string; failed_attempts: number }>(
        "SELECT * FROM pins WHERE purpose = $1 AND email = $2 AND expires_at > now() FOR UPDATE",
        [purpose, email],
      );
      if (!pin) return undefined;
      if (safeEqual(pin.code_hash, hashPin(purpose, email, code))) return pin;
      if (pin.failed_attempts + 1 >= MAX_PIN_ATTEMPTS) {
        await sql.query("DELETE FROM pins WHERE purpose = $1 AND email = $2", [purpose, email]);
      } else {
        await sql.query("UPDATE pins SET failed_attempts = failed_attempts + 1 WHERE purpose = $1 AND email = $2", [
          purpose,
          email,
        ]);
      }
      return undefined;
    });
  }

  async markPinVerified(purpose: PinPurpose, email: string): Promise<void> {
    await this.db.query("UPDATE pins SET verified = true WHERE purpose = $1 AND email = $2", [purpose, normalize(email)]);
  }

  async deletePin(purpose: PinPurpose, email: string): Promise<void> {
    await this.db.query("DELETE FROM pins WHERE purpose = $1 AND email = $2", [purpose, normalize(email)]);
  }

  // Sessions

  async createSession(params: {
    user_id: string;
    refresh_token: string;
    device_label: string;
    user_agent: string;
    ip_address: string;
  }): Promise<AuthSession> {
    await this.db.query(`DELETE FROM sessions WHERE user_id = $1 AND NOT (${LIVE})`, [params.user_id]);
    const [session] = await this.db.query<AuthSession>(
      `INSERT INTO sessions (id, user_id, device_label, user_agent, ip_address, refresh_token_hash)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${PUBLIC_SESSION}`,
      [
        newId("ses"),
        params.user_id,
        params.device_label,
        params.user_agent,
        params.ip_address,
        hashToken(params.refresh_token),
      ],
    );
    return session;
  }

  async isSessionActive(sessionId: string, userId: string): Promise<boolean> {
    const rows = await this.db.query(`SELECT 1 FROM sessions WHERE id = $1 AND user_id = $2 AND ${LIVE}`, [
      sessionId,
      userId,
    ]);
    return rows.length > 0;
  }

  /** Finds a live session by its refresh token and records the activity. */
  async touchSession(refreshToken: string): Promise<AuthSession | undefined> {
    const rows = await this.db.query<AuthSession>(
      `UPDATE sessions SET last_active_at = now() WHERE refresh_token_hash = $1 AND ${LIVE} RETURNING ${PUBLIC_SESSION}`,
      [hashToken(refreshToken)],
    );
    return rows[0];
  }

  async listUserSessions(userId: string, currentRefreshToken?: string): Promise<AuthSession[]> {
    return this.db.query<AuthSession>(
      `SELECT ${PUBLIC_SESSION}, refresh_token_hash = $2 AS is_current FROM sessions
       WHERE user_id = $1 AND ${LIVE} ORDER BY last_active_at DESC`,
      [userId, currentRefreshToken ? hashToken(currentRefreshToken) : ""],
    );
  }

  async listAllSessions(): Promise<AuthSession[]> {
    return this.db.query<AuthSession>(`SELECT ${PUBLIC_SESSION} FROM sessions WHERE ${LIVE} ORDER BY last_active_at DESC`);
  }

  /** Pass `userId` to only revoke a session that belongs to that user. */
  async revokeSession(sessionId: string, userId?: string): Promise<boolean> {
    const rows = await this.db.query(
      `UPDATE sessions SET revoked_at = now()
       WHERE id = $1 AND revoked_at IS NULL AND ($2::text IS NULL OR user_id = $2) RETURNING id`,
      [sessionId, userId ?? null],
    );
    return rows.length > 0;
  }

  async revokeByRefreshToken(refreshToken: string): Promise<void> {
    await this.db.query("UPDATE sessions SET revoked_at = now() WHERE refresh_token_hash = $1 AND revoked_at IS NULL", [
      hashToken(refreshToken),
    ]);
  }

  async revokeAllUserSessions(userId: string, exceptRefreshToken?: string): Promise<number> {
    const rows = await this.db.query(
      `UPDATE sessions SET revoked_at = now()
       WHERE user_id = $1 AND revoked_at IS NULL AND refresh_token_hash <> $2 RETURNING id`,
      [userId, exceptRefreshToken ? hashToken(exceptRefreshToken) : ""],
    );
    return rows.length;
  }

  // Desktop pairing

  async createDesktopFlow(params: {
    device_name: string;
    platform: string;
    hwid: string;
  }): Promise<{ flow_id: string; poll_token: string; expires_at: string }> {
    const pollToken = newId("pt", 16);
    // Kept a little past expiry so the desktop app can still read the final status
    await this.db.query("DELETE FROM desktop_flows WHERE expires_at < now() - interval '10 minutes'");
    const [flow] = await this.db.query<{ flow_id: string; expires_at: string }>(
      `INSERT INTO desktop_flows (flow_id, poll_token_hash, device_name, platform, hwid, expires_at)
       VALUES ($1, $2, $3, $4, $5, now() + interval '5 minutes') RETURNING flow_id, expires_at`,
      [newId("df", 12), hashToken(pollToken), params.device_name, params.platform, params.hwid],
    );
    return { ...flow, poll_token: pollToken };
  }

  async getDesktopFlow(flowId: string): Promise<DesktopAuthFlow | undefined> {
    return (await this.db.query<DesktopAuthFlow>(`SELECT ${FLOW} FROM desktop_flows WHERE flow_id = $1`, [flowId]))[0];
  }

  /** Same, for the desktop app that started the flow. */
  async pollDesktopFlow(flowId: string, pollToken: string): Promise<DesktopAuthFlow | undefined> {
    const rows = await this.db.query<DesktopAuthFlow>(
      `SELECT ${FLOW} FROM desktop_flows WHERE flow_id = $1 AND poll_token_hash = $2`,
      [flowId, hashToken(pollToken)],
    );
    return rows[0];
  }

  /** Answers a pending flow once; returns undefined if it was already answered or has expired. */
  async decideDesktopFlow(flowId: string, userId: string, approve: boolean): Promise<DesktopAuthFlow | undefined> {
    const rows = await this.db.query<DesktopAuthFlow>(
      `UPDATE desktop_flows SET status = $2, user_id = $3
       WHERE flow_id = $1 AND status = 'pending' AND expires_at > now() RETURNING ${FLOW}`,
      [flowId, approve ? "authorized" : "denied", approve ? userId : null],
    );
    return rows[0];
  }

  /** True for exactly one caller, who may then be given tokens. */
  async claimDesktopFlow(flowId: string): Promise<boolean> {
    const rows = await this.db.query(
      `UPDATE desktop_flows SET claimed = true
       WHERE flow_id = $1 AND status = 'authorized' AND NOT claimed AND expires_at > now() - interval '10 minutes'
       RETURNING flow_id`,
      [flowId],
    );
    return rows.length > 0;
  }
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function sanitizeWorkspaceMode(mode?: string | null): WorkspaceMode {
  return mode === "team" ? "team" : "personal";
}
