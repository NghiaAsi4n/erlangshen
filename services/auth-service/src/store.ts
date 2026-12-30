import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { loadJsonFile, saveJsonFile } from "@erlangshen/contracts/node";
import type {
  AuthSession,
  DesktopAuthFlow,
  LangCode,
  ThemeMode,
  UserProfile,
  UserRole,
  WorkspaceMode,
} from "@erlangshen/contracts";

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
        return;
      }
    }
    this.seedDefaults();
    this.persist();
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
      id: "usr_admin_001",
      email: "admin@erlangshen.app",
      user_name: "erlangshen_admin",
      display_name: "Erlang Shen Admin",
      role: "admin",
      is_setup_completed: true,
      workspace_mode: "team",
      preferred_lang: "vi",
      preferred_theme: "dark",
      password_hash: bcrypt.hashSync("Admin@123456", 10),
      created_at: now,
      updated_at: now,
    };
    const demo: StoredUser = {
      id: "usr_demo_001",
      email: "demo@erlangshen.app",
      user_name: "creator_demo",
      display_name: "Demo Filmmaker",
      role: "user",
      is_setup_completed: true,
      workspace_mode: "personal",
      preferred_lang: "vi",
      preferred_theme: "dark",
      password_hash: bcrypt.hashSync("Demo@123456", 10),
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
    const code = String(crypto.randomInt(100000, 999999));
    const key = `${purpose}:${email.trim().toLowerCase()}`;
    const challenge: PinChallenge = {
      purpose,
      email: email.trim().toLowerCase(),
      code,
      payload,
      expires_at: Date.now() + 10 * 60 * 1000,
      verified: false,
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
    this.sessions.set(session.id, session);
    this.persist();
    return session;
  }

  findSessionByRefreshToken(refreshToken: string): StoredSession | undefined {
    const h = hashToken(refreshToken);
    for (const s of this.sessions.values()) {
      if (s.refresh_token_hash === h && !s.revoked_at) return s;
    }
    return undefined;
  }

  listUserSessions(userId: string, currentRefreshToken?: string): AuthSession[] {
    const currentHash = currentRefreshToken ? hashToken(currentRefreshToken) : null;
    const out: AuthSession[] = [];
    for (const s of this.sessions.values()) {
      if (s.user_id === userId && !s.revoked_at) {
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
    return count;
  }

  createDesktopFlow(params: { device_name: string; platform: string; hwid: string }): StoredDesktopFlow {
    const now = Date.now();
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
