import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { openDb, type Db } from "@erlangshen/contracts/db";
import { isDevMode } from "@erlangshen/contracts/server";
import type {
  AuthSession,
  DesktopAuthFlow,
  LangCode,
  ThemeMode,
  UserProfile,
  UserRole,
  WorkspaceMode,
} from "@erlangshen/contracts";
import type { GoogleIdentity } from "./google.js";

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
  // Google sign-in replaces PINs by email
  `DROP TABLE pins;
   ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
   ALTER TABLE users ADD COLUMN google_sub text UNIQUE;`,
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
  /** Only the first admin and the dev accounts can sign in with a password. */
  password_hash: string | null;
  google_sub: string | null;
}

const USER_PATCH_COLUMNS = [
  "user_name",
  "display_name",
  "role",
  "is_setup_completed",
  "workspace_mode",
  "preferred_lang",
  "preferred_theme",
] as const;
type UserPatch = Partial<Pick<StoredUser, (typeof USER_PATCH_COLUMNS)[number]>>;

/** The email or username belongs to another account. */
export class ConflictError extends Error {}

/** The admin has closed sign-ups and this person has no account yet. */
export class RegistrationsClosedError extends Error {}

const normalize = (email: string) => email.trim().toLowerCase();
const newId = (prefix: string, bytes = 6) => `${prefix}_${crypto.randomBytes(bytes).toString("hex")}`;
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
      if (user?.password_hash && bcrypt.compareSync(password, user.password_hash)) {
        throw new Error(`${user.email} still uses its public dev password; use a fresh database outside dev mode.`);
      }
    }
    const email = process.env.ADMIN_EMAIL?.trim();
    const password = process.env.ADMIN_PASSWORD;
    if (!email || (await this.countUsers()) > 0) return;
    if (password && (password.length < 12 || DEV_ACCOUNTS.some((a) => a.password === password))) {
      throw new Error("ADMIN_PASSWORD must be a private value of at least 12 characters.");
    }
    // Without a password, this admin signs in with the Google account of that address
    await this.createUser({ email, password_hash: password ? bcrypt.hashSync(password, 10) : undefined, role: "admin" });
  }

  // Users

  toPublicUser(u: StoredUser): UserProfile {
    const { password_hash: _ph, google_sub: _gs, ...rest } = u;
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
    password_hash?: string;
    google_sub?: string;
    display_name?: string;
    preferred_lang?: LangCode;
    preferred_theme?: ThemeMode;
    role?: UserRole;
  }): Promise<StoredUser> {
    const [user] = await this.db.query<StoredUser>(
      `INSERT INTO users (id, email, role, is_setup_completed, preferred_lang, preferred_theme, password_hash,
         google_sub, display_name)
       VALUES ($1, $2, $3, false, $4, $5, $6, $7, $8) ON CONFLICT DO NOTHING RETURNING *`,
      [
        newId("usr"),
        normalize(params.email),
        params.role ?? "user",
        params.preferred_lang ?? "vi",
        params.preferred_theme ?? "dark",
        params.password_hash ?? null,
        params.google_sub ?? null,
        params.display_name ?? null,
      ],
    );
    if (!user) throw new ConflictError("Email is already registered");
    return user;
  }

  /** Finds or creates the account of a Google identity. */
  async signInWithGoogle(google: GoogleIdentity, allowNew: boolean, preferred_lang?: LangCode): Promise<StoredUser> {
    const [known] = await this.db.query<StoredUser>("SELECT * FROM users WHERE google_sub = $1", [google.sub]);
    if (known) return known;
    if (google.ownsEmail) {
      const [linked] = await this.db.query<StoredUser>(
        "UPDATE users SET google_sub = $2, updated_at = now() WHERE email = $1 AND google_sub IS NULL RETURNING *",
        [normalize(google.email), google.sub],
      );
      if (linked) return linked;
    }
    if (!allowNew) throw new RegistrationsClosedError();
    return this.createUser({ email: google.email, google_sub: google.sub, display_name: google.name, preferred_lang });
  }

  async updateUser(id: string, patch: UserPatch): Promise<StoredUser | undefined> {
    const columns = USER_PATCH_COLUMNS.filter((k) => patch[k] !== undefined);
    const values = columns.map((k) => patch[k]);
    const assignments = [...columns.map((k, i) => `${k} = $${i + 2}`), "updated_at = now()"].join(", ");
    try {
      return (
        await this.db.query<StoredUser>(`UPDATE users SET ${assignments} WHERE id = $1 RETURNING *`, [id, ...values])
      )[0];
    } catch (err) {
      if ((err as { code?: string }).code === "23505") throw new ConflictError("Username is already taken");
      throw err;
    }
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
