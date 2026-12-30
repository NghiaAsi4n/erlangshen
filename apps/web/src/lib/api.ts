import {
  AUTH_CHANGE_EVENT,
  STORAGE_KEYS,
  type AuthSession,
  type FeedbackItem,
  type LangCode,
  type LicensedDevice,
  type PlanTier,
  type PublicSystemInfo,
  type ReleaseItem,
  type SubscriptionRecord,
  type ThemeMode,
  type UserProfile,
  type WorkspaceMode,
} from "@erlangshen/contracts";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080/api/v1";

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN);
}

export function getStoredUser(): UserProfile | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(STORAGE_KEYS.USER);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserProfile;
  } catch {
    return null;
  }
}

export function saveAuthSession(
  tokens: { access_token: string; refresh_token: string },
  user: UserProfile,
) {
  localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, tokens.access_token);
  localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, tokens.refresh_token);
  localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

export function updateStoredUser(user: UserProfile) {
  localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

export function clearAuthSession() {
  localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
  localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
  localStorage.removeItem(STORAGE_KEYS.USER);
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

async function request<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    requiresAuth?: boolean;
    headers?: Record<string, string>;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers ?? {}),
  };
  if (options.requiresAuth) {
    const token = getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? (options.body ? "POST" : "GET"),
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getSystem: () => request<PublicSystemInfo>("/public/system"),
  getReleases: () => request<{ items: ReleaseItem[] }>("/public/releases"),
  detectLocale: () => request<{ language: LangCode; theme: ThemeMode }>("/locale/detect"),

  login: (email: string, password: string) =>
    request<{ access_token: string; refresh_token: string; user: UserProfile }>("/auth/login", {
      method: "POST",
      body: { email, password },
    }),

  registerInit: (email: string, password: string) =>
    request<{ message: string; dev_pin?: string }>("/auth/register/init", {
      method: "POST",
      body: { email, password },
    }),

  registerVerify: (email: string, pin: string) =>
    request<{ access_token: string; refresh_token: string; user: UserProfile }>("/auth/register/verify", {
      method: "POST",
      body: { email, pin },
    }),

  forgotPasswordInit: (email: string) =>
    request<{ message: string; dev_pin?: string }>("/auth/forgot-password/init", {
      method: "POST",
      body: { email },
    }),

  forgotPasswordVerifyPin: (email: string, pin: string) =>
    request<{ verified: boolean }>("/auth/forgot-password/verify-pin", {
      method: "POST",
      body: { email, pin },
    }),

  forgotPasswordReset: (email: string, pin: string, new_password: string) =>
    request<{ ok: boolean }>("/auth/forgot-password/reset", {
      method: "POST",
      body: { email, pin, new_password },
    }),

  checkUsername: (user_name: string) =>
    request<{ available: boolean; reason?: string }>(
      `/auth/username/check?user_name=${encodeURIComponent(user_name)}`,
      { requiresAuth: true },
    ),

  completeSetup: (payload: { user_name: string; display_name?: string; workspace_mode: WorkspaceMode }) =>
    request<{ user: UserProfile }>("/auth/setup", {
      method: "POST",
      body: payload,
      requiresAuth: true,
    }),

  updatePreferences: (payload: { preferred_lang?: LangCode; preferred_theme?: ThemeMode; workspace_mode?: WorkspaceMode }) =>
    request<{ user: UserProfile }>("/auth/preferences", {
      method: "PUT",
      body: payload,
      requiresAuth: true,
    }),

  logout: async () => {
    const rt = getRefreshToken();
    clearAuthSession();
    if (rt) {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: rt }),
      }).catch(() => {});
    }
  },

  getMe: () => request<{ user: UserProfile }>("/auth/me", { requiresAuth: true }),
  getSubscription: () => request<{ subscription: SubscriptionRecord }>("/auth/subscription", { requiresAuth: true }),
  updateSubscription: (plan: PlanTier, billing_cycle: "monthly" | "annual") =>
    request<{ subscription: SubscriptionRecord }>("/auth/subscription", {
      method: "POST",
      body: { plan, billing_cycle },
      requiresAuth: true,
    }),

  listDevices: () =>
    request<{ items: LicensedDevice[]; active_count: number; max_workstations: number }>("/auth/devices", {
      requiresAuth: true,
    }),
  revokeDevice: (device_id: string) =>
    request<{ device: LicensedDevice }>("/auth/devices/revoke", {
      method: "POST",
      body: { device_id },
      requiresAuth: true,
    }),

  listSessions: () =>
    request<{ items: AuthSession[] }>("/auth/sessions", {
      requiresAuth: true,
      headers: getRefreshToken() ? { "x-refresh-token": getRefreshToken()! } : {},
    }),
  revokeSession: (payload: { session_id?: string; revoke_others?: boolean }) =>
    request<{ revoked_count: number }>("/auth/sessions/revoke", {
      method: "POST",
      body: { ...payload, current_refresh_token: getRefreshToken() ?? undefined },
      requiresAuth: true,
    }),

  getDesktopFlow: (flowId: string) =>
    request<{ flow: { flow_id: string; device_name: string; platform: string; hwid: string; status: string } }>(
      `/auth/desktop/flow/${encodeURIComponent(flowId)}`,
    ),
  authorizeDesktopFlow: (flow_id: string, approve = true) =>
    request<{ status: string }>("/auth/desktop/authorize", {
      method: "POST",
      body: { flow_id, approve },
      requiresAuth: true,
    }),

  submitFeedback: (payload: { category: "bug" | "feature" | "general"; subject: string; message: string; email?: string }) =>
    request("/feedback", { method: "POST", body: payload, requiresAuth: Boolean(getAccessToken()) }),

  // Admin
  adminOverview: () =>
    request<{ total_users: number; total_devices: number; total_releases: number; telemetry: Record<string, number> }>(
      "/admin/overview",
      { requiresAuth: true },
    ),
  adminUsers: () => request<{ items: UserProfile[]; total: number }>("/admin/users", { requiresAuth: true }),
  adminDevices: () =>
    request<{ items: LicensedDevice[]; banned_hwids: string[] }>("/admin/devices", { requiresAuth: true }),
  adminBanHwid: (hwid: string) =>
    request("/admin/devices/ban-hwid", { method: "POST", body: { hwid }, requiresAuth: true }),
  adminUnbanHwid: (hwid: string) =>
    request("/admin/devices/unban-hwid", { method: "POST", body: { hwid }, requiresAuth: true }),
  adminFeedbacks: () => request<{ items: FeedbackItem[] }>("/admin/feedback", { requiresAuth: true }),
  adminUpdateFeedback: (id: string, status: FeedbackItem["status"]) =>
    request(`/admin/feedback/${encodeURIComponent(id)}`, { method: "PATCH", body: { status }, requiresAuth: true }),
};
