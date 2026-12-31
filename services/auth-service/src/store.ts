import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { loadJsonFile, saveJsonFile } from "@erlangshen/contracts/node";
import { isDevMode, safeEqual } from "@erlangshen/contracts/server";
import type {
  AuthSession,
  DesktopAuthFlow,
  LangCode,
  ThemeMode,
  UserProfile,
  UserRole,
  WorkspaceMode,
} from "@erlangshen/contracts";

const MAX_PIN_ATTEMPTS = 5;
const SESSION_IDLE_MS = 30 * 86400_000;
const DESKTOP_FLOW_RETENTION_MS = 10 * 60_000;

/** Published in the README for local work; rejected outside dev mode. */
const DEV_ACCOUNTS = [
  { id: "usr_admin_001", email: "admin@erlangshen.app", password: "Admin@123456" },
  { id: "usr_demo_001", email: "demo@erlangshen.app", password: "Demo@123456" },
];

export interface StoredUser extends UserProfile {
  password_hash: string;
}

export interface StoredSession extends AuthSession {
  refresh_token_hash: string;
}

export interface PinChallenge {
  purpose: "register" | "forgot_password" | "change_email_current" | "change_email_new";
  email: string;
  code: string;
  payload?: Record<string, unknown>;
  expires_at: number;
  verified: boolean;
  failed_attempts: number;
}

export interface StoredDesktopFlow extends DesktopAuthFlow {
  poll_token: string;
  issued_tokens?: {
    access_token: string;
    refresh_token: string;
    user: UserProfile;
  };
}

export class AuthStore {
  users = new Map<string, StoredUser>();
  usersByEmail = new Map<string, string>();
  sessions = new Map<string, StoredSession>();
  pins = new Map<string, PinChallenge>();
  desktopFlows = new Map<string, StoredDesktopFlow>();
  private dataFile: string | null;

  constructor(dataFile?: string | null) {
    this.dataFile = dataFile ?? process.env.AUTH_DATA_FILE ?? null;
    if (this.dataFile) {
      const saved = loadJsonFile<{ users: StoredUser[]; sessions: StoredSession[] }>(this.dataFile);
      if (saved?.users?.length) {
        for (const u of saved.users) {
          this.users.set(u.id, u);
          this.usersByEmail.set(u.email.toLowerCase(), u.id);
        }
        for (const s of saved.sessions ?? []) {
          this.sessions.set(s.id, s);
        }
        this.rejectDevAccounts();
        return;
      }
    }
    if (isDevMode()) this.seedDefaults();
    else this.seedAdminFromEnv();
    this.persist();
  }

  /** A data file created in dev mode must not carry its public passwords into production. */
  private rejectDevAccounts() {
    if (isDevMode()) return;
    for (const { id, password } of DEV_ACCOUNTS) {
      const user = this.users.get(id);
      if (user && bcrypt.compareSync(password, user.password_hash)) {
        throw new Error(`${user.email} still uses its public dev password; use a fresh AUTH_DATA_FILE outside dev mode.`);
      }
    }
  }

  private seedAdminFromEnv() {
    const email = process.env.ADMIN_EMAIL?.trim();
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password) return;
    if (password.length < 12 || DEV_ACCOUNTS.some((a) => a.password === password)) {
      throw new Error("ADMIN_PASSWORD must be a private value of at least 12 characters.");
    }
    this.createUser({ email, password, role: "admin" });
  }

  persist() {
    if (!this.dataFile) return;
    saveJsonFile(this.dataFile, {
      users: Array.from(this.users.values()),
      sessions: Array.from(this.sessions.values()),
    });
  }

  private seedDefaults() {
    const now = new Date().toISOString();
    const admin: StoredUser = {
      id: DEV_ACCOUNTS[0].id,
      email: DEV_ACCOUNTS[0].email,
      user_name: "erlangshen_admin",
      display_name: "Erlang Shen Admin",
      role: "admin",
      is_setup_completed: true,
      workspace_mode: "team",
      preferred_lang: "vi",
      preferred_theme: "dark",
      password_hash: bcrypt.hashSync(DEV_ACCOUNTS[0].password, 10),
      created_at: now,
      updated_at: now,
    };
    const demo: StoredUser = {
      id: DEV_ACCOUNTS[1].id,
      email: DEV_ACCOUNTS[1].email,
      user_name: "creator_demo",
      display_name: "Demo Filmmaker",
      role: "user",
      is_setup_completed: true,
      workspace_mode: "personal",
      preferred_lang: "vi",
      preferred_theme: "dark",
      password_hash: bcrypt.hashSync(DEV_ACCOUNTS[1].password, 10),
      created_at: now,
      updated_at: now,
    };
    for (const u of [admin, demo]) {
      this.users.set(u.id, u);
      this.usersByEmail.set(u.email.toLowerCase(), u.id);
    }
  }

  toPublicUser(u: StoredUser): UserProfile {
    const { password_hash: _ph, ...rest } = u;
    return rest;
  }

  findByEmail(email: string): StoredUser | undefined {
    const id = this.usersByEmail.get(email.trim().toLowerCase());
    return id ? this.users.get(id) : undefined;
  }

  isUsernameTaken(username: string, excludeUserId?: string): boolean {
    const target = username.trim().toLowerCase();
    for (const u of this.users.values()) {
      if (u.id === excludeUserId) continue;
      if (u.user_name?.toLowerCase() === target) return true;
    }
    return false;
  }

  createUser(params: {
    email: string;
    password: string;
    preferred_lang?: LangCode;
    preferred_theme?: ThemeMode;
    role?: UserRole;
  }): StoredUser {
    const now = new Date().toISOString();
    const user: StoredUser = {
      id: `usr_${crypto.randomBytes(6).toString("hex")}`,
      email: params.email.trim().toLowerCase(),
      user_name: null,
      display_name: null,
      role: params.role ?? "user",
      is_setup_completed: false,
      workspace_mode: null,
      preferred_lang: params.preferred_lang ?? "vi",
      preferred_theme: params.preferred_theme ?? "dark",
      password_hash: bcrypt.hashSync(params.password, 10),
      created_at: now,
      updated_at: now,
    };
    this.users.set(user.id, user);
    this.usersByEmail.set(user.email, user.id);
    this.persist();
    return user;
  }

  updateUser(id: string, patch: Partial<Omit<StoredUser, "id" | "created_at">>): StoredUser | undefined {
    const existing = this.users.get(id);
    if (!existing) return undefined;
    if (patch.email && patch.email.toLowerCase() !== existing.email) {
      this.usersByEmail.delete(existing.email);
      this.usersByEmail.set(patch.email.toLowerCase(), id);
    }
    const updated: StoredUser = {
      ...existing,
      ...patch,
      email: patch.email ? patch.email.toLowerCase() : existing.email,
      updated_at: new Date().toISOString(),
    };
    this.users.set(id, updated);
    this.persist();
    return updated;
  }

  createPin(purpose: PinChallenge["purpose"], email: string, payload?: Record<string, unknown>): PinChallenge {
    const code = String(crypto.randomInt(100000, 1000000));
    const key = `${purpose}:${email.trim().toLowerCase()}`;
    for (const [k, p] of this.pins) {
      if (p.expires_at < Date.now()) this.pins.delete(k);
    }
    const challenge: PinChallenge = {
      purpose,
      email: email.trim().toLowerCase(),
      code,
      payload,
      expires_at: Date.now() + 10 * 60 * 1000,
      verified: false,
      failed_attempts: 0,
    };
    this.pins.set(key, challenge);
    return challenge;
  }

  getPin(purpose: PinChallenge["purpose"], email: string): PinChallenge | undefined {
    const key = `${purpose}:${email.trim().toLowerCase()}`;
    const p = this.pins.get(key);
    if (!p || p.expires_at < Date.now()) return undefined;
    return p;
  }

  /** Returns the challenge when the code matches; discards it after too many wrong guesses. */
  checkPin(purpose: PinChallenge["purpose"], email: string, code: string): PinChallenge | undefined {
    const challenge = this.getPin(purpose, email);
    if (!challenge) return undefined;
    if (safeEqual(challenge.code, code)) return challenge;
    challenge.failed_attempts += 1;
    if (challenge.failed_attempts >= MAX_PIN_ATTEMPTS) this.deletePin(purpose, email);
    return undefined;
  }

  deletePin(purpose: PinChallenge["purpose"], email: string) {
    this.pins.delete(`${purpose}:${email.trim().toLowerCase()}`);
  }

  createSession(params: {
    user_id: string;
    refresh_token: string;
    device_label: string;
    user_agent: string;
    ip_address: string;
  }): StoredSession {
    const now = new Date().toISOString();
    const session: StoredSession = {
      id: `ses_${crypto.randomBytes(6).toString("hex")}`,
      user_id: params.user_id,
      device_label: params.device_label,
      user_agent: params.user_agent,
      ip_address: params.ip_address,
      refresh_token_hash: hashToken(params.refresh_token),
      created_at: now,
      last_active_at: now,
      revoked_at: null,
    };
    for (const [id, s] of this.sessions) {
      if (!this.isLive(s)) this.sessions.delete(id);
    }
    this.sessions.set(session.id, session);
    this.persist();
    return session;
  }

  /** Revoked sessions and sessions unused for 30 days are both dead. */
  private isLive(s: StoredSession): boolean {
    return !s.revoked_at && Date.now() - Date.parse(s.last_active_at) < SESSION_IDLE_MS;
  }

  isSessionActive(sessionId: string, userId: string): boolean {
    const s = this.sessions.get(sessionId);
    return Boolean(s && s.user_id === userId && this.isLive(s));
  }

  findSessionByRefreshToken(refreshToken: string): StoredSession | undefined {
    const h = hashToken(refreshToken);
    for (const s of this.sessions.values()) {
      if (s.refresh_token_hash === h && this.isLive(s)) return s;
    }
    return undefined;
  }

  listUserSessions(userId: string, currentRefreshToken?: string): AuthSession[] {
    const currentHash = currentRefreshToken ? hashToken(currentRefreshToken) : null;
    const out: AuthSession[] = [];
    for (const s of this.sessions.values()) {
      if (s.user_id === userId && this.isLive(s)) {
        const { refresh_token_hash: _rh, ...pub } = s;
        out.push({ ...pub, is_current: currentHash ? s.refresh_token_hash === currentHash : false });
      }
    }
    return out;
  }

  revokeSession(sessionId: string): boolean {
    const s = this.sessions.get(sessionId);
    if (!s || s.revoked_at) return false;
    s.revoked_at = new Date().toISOString();
    this.persist();
    return true;
  }

  revokeAllUserSessions(userId: string, exceptRefreshToken?: string): number {
    const keepHash = exceptRefreshToken ? hashToken(exceptRefreshToken) : null;
    let count = 0;
    const now = new Date().toISOString();
    for (const s of this.sessions.values()) {
      if (s.user_id === userId && !s.revoked_at) {
        if (keepHash && s.refresh_token_hash === keepHash) continue;
        s.revoked_at = now;
        count++;
      }
    }
    if (count > 0) this.persist();
    return count;
  }

  createDesktopFlow(params: { device_name: string; platform: string; hwid: string }): StoredDesktopFlow {
    const now = Date.now();
    // Kept a little past expiry so the desktop app can still read the final status
    for (const [id, f] of this.desktopFlows) {
      if (Date.parse(f.expires_at) + DESKTOP_FLOW_RETENTION_MS < now) this.desktopFlows.delete(id);
    }
    const flow: StoredDesktopFlow = {
      flow_id: `df_${crypto.randomBytes(12).toString("hex")}`,
      poll_token: `pt_${crypto.randomBytes(16).toString("hex")}`,
      device_name: params.device_name,
      platform: params.platform,
      hwid: params.hwid,
      status: "pending",
      user_id: null,
      created_at: new Date(now).toISOString(),
      expires_at: new Date(now + 5 * 60 * 1000).toISOString(),
    };
    this.desktopFlows.set(flow.flow_id, flow);
    return flow;
  }
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function sanitizeWorkspaceMode(mode?: string | null): WorkspaceMode {
  return mode === "team" ? "team" : "personal";
}
