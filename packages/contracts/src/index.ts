export type PlanTier = "free" | "plus" | "pro" | "ultra";
export type PaidPlanTier = Exclude<PlanTier, "free">;
export type BillingCycle = "monthly" | "annual";
export type UserRole = "user" | "admin";
export type WorkspaceMode = "personal" | "team";
export type ThemeMode = "light" | "dark";
export type LangCode = "en" | "vi";

export const BRAND_NAME = "ERLANG SHEN";
export const DEEP_LINK_SCHEME = "erlangshen";

export const STORAGE_KEYS = {
  ACCESS_TOKEN: "erlangshen_access_token",
  REFRESH_TOKEN: "erlangshen_refresh_token",
  USER: "erlangshen_user",
  THEME: "erlangshen_theme",
  LANG: "erlangshen_lang",
  PENDING_DESKTOP_AUTH_NEXT: "erlangshen_pending_desktop_auth_next",
} as const;

export const AUTH_CHANGE_EVENT = "erlangshen-auth-change";

export interface PlanPricing {
  tier: PaidPlanTier;
  rank: number;
  maxWorkstations: number;
  monthlyQuotaCredits: number;
  monthlyPriceVnd: number;
  annualMonthlyPriceVnd: number;
  annualTotalPriceVnd: number;
  regularMonthlyPriceVnd: number;
  annualRegularPriceVnd: number;
  monthlyPriceLabel: string;
  annualPriceLabel: string;
  annualTotalPriceLabel: string;
  regularPriceLabel: string;
  annualRegularPriceLabel: string;
}

export const PLAN_CATALOG: Record<PaidPlanTier, PlanPricing> = {
  plus: {
    tier: "plus",
    rank: 1,
    maxWorkstations: 1,
    monthlyQuotaCredits: 1000,
    monthlyPriceVnd: 13_000,
    annualMonthlyPriceVnd: 10_000,
    annualTotalPriceVnd: 120_000,
    regularMonthlyPriceVnd: 50_000,
    annualRegularPriceVnd: 600_000,
    monthlyPriceLabel: "13.000 đ",
    annualPriceLabel: "10.000 đ",
    annualTotalPriceLabel: "120.000 đ",
    regularPriceLabel: "50.000 đ",
    annualRegularPriceLabel: "600.000 đ",
  },
  pro: {
    tier: "pro",
    rank: 2,
    maxWorkstations: 3,
    monthlyQuotaCredits: 6000,
    monthlyPriceVnd: 70_000,
    annualMonthlyPriceVnd: 56_000,
    annualTotalPriceVnd: 672_000,
    regularMonthlyPriceVnd: 350_000,
    annualRegularPriceVnd: 4_200_000,
    monthlyPriceLabel: "70.000 đ",
    annualPriceLabel: "56.000 đ",
    annualTotalPriceLabel: "672.000 đ",
    regularPriceLabel: "350.000 đ",
    annualRegularPriceLabel: "4.200.000 đ",
  },
  ultra: {
    tier: "ultra",
    rank: 3,
    maxWorkstations: 10,
    monthlyQuotaCredits: 50000,
    monthlyPriceVnd: 2_550_000,
    annualMonthlyPriceVnd: 2_040_000,
    annualTotalPriceVnd: 24_480_000,
    regularMonthlyPriceVnd: 9_999_000,
    annualRegularPriceVnd: 119_988_000,
    monthlyPriceLabel: "2.550.000 đ",
    annualPriceLabel: "2.040.000 đ",
    annualTotalPriceLabel: "24.480.000 đ",
    regularPriceLabel: "9.999.000 đ",
    annualRegularPriceLabel: "119.988.000 đ",
  },
};

export interface UserProfile {
  id: string;
  email: string;
  user_name: string | null;
  display_name: string | null;
  role: UserRole;
  is_setup_completed: boolean;
  workspace_mode: WorkspaceMode | null;
  preferred_lang: LangCode;
  preferred_theme: ThemeMode;
  created_at: string;
  updated_at: string;
}

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: "Bearer";
  expires_in: number;
}

export interface AuthSession {
  id: string;
  user_id: string;
  device_label: string;
  user_agent: string;
  ip_address: string;
  is_current?: boolean;
  created_at: string;
  last_active_at: string;
  revoked_at: string | null;
}

export interface DesktopAuthFlow {
  flow_id: string;
  device_name: string;
  platform: string;
  hwid: string;
  status: "pending" | "authorized" | "expired" | "denied";
  user_id: string | null;
  created_at: string;
  expires_at: string;
}

export interface SubscriptionRecord {
  user_id: string;
  plan: PlanTier;
  billing_cycle: BillingCycle;
  status: "active" | "canceled" | "past_due";
  max_workstations: number;
  monthly_quota_credits: number;
  used_quota_credits: number;
  renews_at: string | null;
  updated_at: string;
}

export interface LicensedDevice {
  id: string;
  user_id: string;
  hwid: string;
  device_name: string;
  platform: "windows" | "macos" | "linux";
  arch: string;
  app_version: string;
  status: "active" | "revoked" | "banned";
  last_seen_at: string;
  created_at: string;
}

export interface ReleaseArtifact {
  platform: "windows" | "macos" | "linux";
  arch: "x64" | "arm64";
  filename: string;
  download_url: string;
  sha256: string;
  size_label: string;
  verify_cmd: string;
}

export interface ReleaseItem {
  id: string;
  version: string;
  channel: "stable" | "beta";
  title: string;
  summary: string;
  release_notes: string;
  force_update: boolean;
  is_latest: boolean;
  is_published: boolean;
  artifacts: ReleaseArtifact[];
  released_at: string;
  updated_at: string;
  updated_by: string;
}

export interface PublicSystemInfo {
  site_name: string;
  support_email: string;
  registrations_enabled: boolean;
  desktop_login_enabled: boolean;
  maintenance_mode: boolean;
  min_desktop_version: string;
  default_ai_model: string;
  announcement: {
    enabled: boolean;
    variant: "info" | "warning" | "success";
    text_en: string;
    text_vi: string;
    link_url: string;
  };
  feature_flags: {
    cli_access: boolean;
    local_asr_models: boolean;
    paddle_checkout: boolean;
    public_feedback: boolean;
  };
  latest_release: ReleaseItem | null;
  server_time: string;
}

export interface FeedbackItem {
  id: string;
  user_id: string | null;
  email: string | null;
  category: "bug" | "feature" | "general";
  subject: string;
  message: string;
  status: "open" | "triaged" | "resolved" | "closed";
  created_at: string;
  updated_at: string;
}

export interface ApiErrorEnvelope {
  error: string;
  code: string;
  details?: unknown;
}

