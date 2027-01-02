export type PlanTier = "free" | "plus" | "pro" | "ultra";
export type PaidPlanTier = Exclude<PlanTier, "free">;
export type BillingCycle = "monthly" | "annual";
export type UserRole = "user" | "admin";
export type WorkspaceMode = "personal" | "team";
export type ThemeMode = "light" | "dark";
export type LangCode = "en" | "vi";
export type ExportResolution = "720p" | "1080p" | "4k";
export type CheckoutOrderStatus = "pending" | "paid" | "expired" | "canceled";
export type FeedbackScope = "web" | "desktop" | "ai" | "billing" | "other";
export type FeedbackSeverity = "low" | "medium" | "high";

export const APP_VERSION = "0.1.0";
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

export interface PlanEntitlements {
  tier: PlanTier;
  maxWorkstations: number;
  maxProjects: number;
  monthlyQuotaCredits: number;
  analyseScenes: boolean;
  scriptGeneration: boolean;
  edgeTtsVoiceover: boolean;
  vbeeVoiceover: boolean;
  timelineEdit: boolean;
  youtubeIngest: boolean;
  mp4Export: boolean;
  maxExportResolution: ExportResolution;
  hardwareAcceleration: boolean;
  prioritySupport: boolean;
}

export const PLAN_ENTITLEMENTS: Record<PlanTier, PlanEntitlements> = {
  free: {
    tier: "free",
    maxWorkstations: 0,
    maxProjects: 2,
    monthlyQuotaCredits: 100,
    analyseScenes: true,
    scriptGeneration: true,
    edgeTtsVoiceover: true,
    vbeeVoiceover: false,
    timelineEdit: false,
    youtubeIngest: false,
    mp4Export: false,
    maxExportResolution: "720p",
    hardwareAcceleration: false,
    prioritySupport: false,
  },
  plus: {
    tier: "plus",
    maxWorkstations: 1,
    maxProjects: 10,
    monthlyQuotaCredits: 1000,
    analyseScenes: true,
    scriptGeneration: true,
    edgeTtsVoiceover: true,
    vbeeVoiceover: false,
    timelineEdit: false,
    youtubeIngest: true,
    mp4Export: true,
    maxExportResolution: "720p",
    hardwareAcceleration: false,
    prioritySupport: false,
  },
  pro: {
    tier: "pro",
    maxWorkstations: 3,
    maxProjects: 50,
    monthlyQuotaCredits: 6000,
    analyseScenes: true,
    scriptGeneration: true,
    edgeTtsVoiceover: true,
    vbeeVoiceover: true,
    timelineEdit: true,
    youtubeIngest: true,
    mp4Export: true,
    maxExportResolution: "1080p",
    hardwareAcceleration: true,
    prioritySupport: false,
  },
  ultra: {
    tier: "ultra",
    maxWorkstations: 10,
    maxProjects: 500,
    monthlyQuotaCredits: 50000,
    analyseScenes: true,
    scriptGeneration: true,
    edgeTtsVoiceover: true,
    vbeeVoiceover: true,
    timelineEdit: true,
    youtubeIngest: true,
    mp4Export: true,
    maxExportResolution: "4k",
    hardwareAcceleration: true,
    prioritySupport: true,
  },
};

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

/** One change of the AI credits. A refund has negative credits. */
export interface QuotaEvent {
  id: number;
  credits: number;
  action: string;
  created_at: string;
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

/** Editable by an admin. api-gateway enforces the switches; the apps show the announcement. */
export interface PublicSystemInfo {
  site_name: string;
  support_email: string;
  registrations_enabled: boolean;
  desktop_login_enabled: boolean;
  feedback_enabled: boolean;
  maintenance_mode: boolean;
  min_desktop_version: string;
  announcement: {
    enabled: boolean;
    variant: "info" | "warning" | "success";
    text_en: string;
    text_vi: string;
    link_url: string;
  };
  latest_release: ReleaseItem | null;
  server_time: string;
}

export interface FeedbackItem {
  id: string;
  user_id: string | null;
  email: string | null;
  category: "bug" | "feature" | "general";
  scope?: FeedbackScope;
  severity?: FeedbackSeverity;
  subject: string;
  message: string;
  attachment_name?: string | null;
  attachment_data_url?: string | null;
  status: "open" | "triaged" | "resolved" | "closed";
  created_at: string;
  updated_at: string;
}

export interface CheckoutOrderRecord {
  id: string;
  user_id: string;
  plan: PaidPlanTier;
  billing_cycle: BillingCycle;
  amount_vnd: number;
  transfer_code: string;
  bank_name: string;
  bank_account_no: string;
  bank_account_name: string;
  qr_url: string;
  status: CheckoutOrderStatus;
  created_at: string;
  expires_at: string;
  paid_at: string | null;
}

export interface ContactMessage {
  id: string;
  user_id: string | null;
  name: string;
  email: string;
  subject: string;
  message: string;
  source: "contact" | "support";
  status: "open" | "replied" | "closed";
  created_at: string;
  updated_at: string;
}

export interface RoadmapItem {
  id: string;
  code: string;
  quarter: string;
  title: string;
  summary: string;
  status: "planned" | "in_progress" | "shipped";
  progress_pct: number;
  votes: number;
  tags: string[];
}

export interface PromptPreset {
  id: string;
  code: string;
  name: string;
  genre: string;
  tone: "cinematic" | "dramatic" | "documentary" | "fast-paced";
  default_tempo: number;
  description: string;
  prompt_template: string;
  pacing_curve: number[];
}

export interface EsProjectManifest {
  schema_version: "1.0.0";
  id: string;
  title: string;
  server_label: string;
  video_path: string;
  youtube_url?: string | null;
  duration_ms?: number | null;
  scenes: Array<{
    index: number;
    start_ms: number;
    end_ms: number;
    summary: string;
    selected: boolean;
  }>;
  script_text: string;
  voice: {
    provider: "vbee" | "edge-tts" | "openai";
    voice_id: string;
    speed: number;
  };
  export_settings: {
    resolution: ExportResolution;
    audio_ducking: boolean;
    narration_volume: number;
  };
  checksum?: string;
  created_at: string;
  updated_at: string;
}

export interface ApiErrorEnvelope {
  error: string;
  code: string;
  details?: unknown;
}

