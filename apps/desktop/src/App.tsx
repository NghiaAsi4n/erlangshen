import { useEffect, useMemo, useRef, useState } from "react";
import { APP_VERSION, PLAN_ENTITLEMENTS, type LangCode, type PlanEntitlements, type PublicSystemInfo } from "@erlangshen/contracts";
import { Film, WifiOff } from "lucide-react";
import type { ChatActions } from "./components/ChatMenu";
import { Composer } from "./components/Composer";
import { ErlangMark } from "./components/ErlangMark";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { FeedbackDialog, type FeedbackCategory } from "./components/FeedbackDialog";
import { Greeting } from "./components/Greeting";
import { Hound } from "./components/Hound";
import { savedMark, type Mark } from "./components/PixelMark";
import { SeasonScene } from "./components/SeasonScene";
import { SettingsDialog, type SettingsPage } from "./components/settings/SettingsDialog";
import { Sidebar } from "./components/Sidebar";
import { sidebarWidth } from "./components/SidebarResizer";
import { Tooltips } from "./components/Tooltips";
import { ZoomToast } from "./components/ZoomToast";
import { StudioArtifactPanel } from "./components/StudioArtifactPanel";
import { TitleBar } from "./components/TitleBar";
import { pickGreeting } from "./greeting";
import { useZoom } from "./zoom";
import { announceDone, isQuiet, parsePrefs, PREFS_STORAGE_KEY, type Prefs } from "./prefs";
import { getLang, locale, retranslate, setLang, t } from "./i18n";
import { exportRefusal, firstChat, isOlderVersion, localizeProject, modelLabel, narrationByScene, patchChat, readIntent, sceneDialogue, takeChat, withOpenChat, withUniqueIds, type Quota } from "./studio";
import { sceneOn } from "./scene";
import type {
  ArtifactTab,
  ChatMessage,
  DialogueLine,
  EngineCapabilities,
  ExportSettings,
  Effort,
  ModelOption,
  NarrationPart,
  PresetOption,
  ProjectChat,
  SceneItem,
  StudioProject,
  VoiceOption,
} from "./types";
import { WEATHER_CITIES, fetchWeather, type Weather, type WeatherCity } from "./weather";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8080/api/v1";
const WEB_BASE = import.meta.env.VITE_WEB_URL || "http://localhost:3000";
const LOCAL_ENGINE = import.meta.env.VITE_ENGINE_URL || "http://127.0.0.1:18920";

async function readEngineToken(): Promise<string> {
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<string>("get_engine_token");
  } catch {
    // Browser preview has no native bridge; opt in through apps/desktop/.env.local
    return (import.meta.env.DEV && import.meta.env.VITE_ENGINE_TOKEN) || "";
  }
}

/** Reads the token per call because the engine may create it after the app has started. */
async function engineFetch(path: string, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = { "x-engine-token": await readEngineToken() };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  return fetch(`${LOCAL_ENGINE}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const thumbnails = new Map<string, Promise<string>>();

/** One frame of the film as a data URL, cut by the local engine. */
function loadThumbnail(videoPath: string, timestampMs: number): Promise<string> {
  const key = `${timestampMs}|${videoPath}`;
  let image = thumbnails.get(key);
  if (!image) {
    image = engineFetch("/projects/preview/thumbnail", { video_path: videoPath, timestamp_ms: timestampMs, width: 160 })
      .then((res) => readJson<{ data_url: string }>(res, t("Không có ảnh xem trước", "No preview image")))
      .then((data) => data.data_url);
    image.catch(() => thumbnails.delete(key)); // the engine may be back later
    thumbnails.set(key, image);
  }
  return image;
}

/** Reads a JSON reply, or throws with the reason the server gave. */
async function readJson<T>(res: Response, fallback: string): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { detail?: unknown; error?: unknown };
  if (res.ok) return data as T;
  // Validation errors carry a list of objects rather than a message
  const reason = [data.detail, data.error].find((v) => typeof v === "string") as string | undefined;
  throw new Error(reason ?? `${fallback} (HTTP ${res.status})`);
}

const PROJECTS_STORAGE_KEY = "erlangshen_desktop_projects_v1";
const TOKEN_STORAGE_KEY = "erlangshen_desktop_token";
const REFRESH_STORAGE_KEY = "erlangshen_desktop_refresh_token";
const USER_STORAGE_KEY = "erlangshen_desktop_user_label";
const EMAIL_STORAGE_KEY = "erlangshen_desktop_user_email";
const SIDEBAR_WIDTH_STORAGE_KEY = "erlangshen_desktop_sidebar_width";
const WEATHER_CITY_STORAGE_KEY = "erlangshen_desktop_weather_city";
const MODEL_STORAGE_KEY = "erlangshen_desktop_ai_model";
const EFFORT_STORAGE_KEY = "erlangshen_desktop_ai_effort";
const MARK_STORAGE_KEY = "erlangshen_desktop_greeting_mark";

/** Used until the server answers. It adds Vbee voices when it has credentials for them. */
const DEFAULT_VOICES: VoiceOption[] = [
  { id: "vi-VN-NamMinhNeural", name: "Edge-TTS — Nam Minh (Tiếng Việt · Nam)", lang: "vi", provider: "edge-tts" },
  { id: "vi-VN-HoaiMyNeural", name: "Edge-TTS — Hoài My (Tiếng Việt · Nữ)", lang: "vi", provider: "edge-tts" },
  { id: "en-US-ChristopherNeural", name: "Edge-TTS — Christopher (Cinematic EN)", lang: "en", provider: "edge-tts" },
];

const DEFAULT_EXPORT: ExportSettings = {
  resolution: "1080p",
  audioDucking: true,
  narrationVolume: 1.0,
  outputPath: "erlang_shen_final.mp4",
};

const INITIAL_PROJECTS: StudioProject[] = [
  {
    id: "prj_01",
    name: t("Dự án đầu tiên", "First project"),
    serverLabel: "Local Workstation",
    online: true,
    chats: [
      {
        id: "chat_01",
        title: t("Phiên dựng phim mới", "New film session"),
        updatedAt: t("Vừa xong", "Just now"),
        videoPath: "",
        youtubeUrl: "",
        messages: [],
        scenes: [],
        scriptText: "",
        tone: "cinematic",
        language: "vi",
        targetDurationSec: 90,
        exportSettings: { ...DEFAULT_EXPORT, outputPath: "prj_01_final.mp4" },
      },
    ],
  },
];

function blankChat(id: string, projectId: string): ProjectChat {
  return {
    id,
    title: t("Phiên dựng phim mới", "New film session"),
    updatedAt: t("Vừa xong", "Just now"),
    videoPath: "",
    youtubeUrl: "",
    messages: [],
    scenes: [],
    scriptText: "",
    tone: "cinematic",
    language: "vi",
    targetDurationSec: 90,
    exportSettings: { ...DEFAULT_EXPORT, outputPath: `${projectId}_${Date.now()}.mp4` },
  };
}

function loadInitialProjects(): StudioProject[] {
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (!raw) return INITIAL_PROJECTS;
    const parsed = JSON.parse(raw) as StudioProject[];
    return Array.isArray(parsed) && parsed.length > 0 ? withUniqueIds(parsed).map(localizeProject) : INITIAL_PROJECTS;
  } catch {
    return INITIAL_PROJECTS;
  }
}

async function openExternal(url: string) {
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("open_external_url", { url });
  } catch {
    window.open(url, "_blank");
  }
}

function openWeb(path: string) {
  openExternal(`${WEB_BASE}${path}`);
}

/** fetch() reports an unreachable server as a bare TypeError. */
function errorText(err: unknown): string {
  if (err instanceof TypeError) return t("Không kết nối được tới máy chủ hoặc Local Engine.", "Could not reach the server or the Local Engine.");
  return err instanceof Error ? err.message : t("Đã xảy ra lỗi.", "Something went wrong.");
}

export function App() {
  const [projects, setProjects] = useState<StudioProject[]>(loadInitialProjects);
  const [activeProjectId, setActiveProjectId] = useState(() => loadInitialProjects()[0].id);
  const [activeChatId, setActiveChatId] = useState<string | null>(() => firstChat(loadInitialProjects()[0]).id);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const { percent: zoomPercent, resetZoom, level: zoomLevel, setLevel: setZoomLevel } = useZoom();
  const [prefs, setPrefs] = useState(() => parsePrefs(localStorage.getItem(PREFS_STORAGE_KEY)));
  const changePrefs = (patch: Partial<Prefs>) => setPrefs((prev) => ({ ...prev, ...patch }));
  const [settingsPage, setSettingsPage] = useState<SettingsPage>("account");
  function openSettings(page?: SettingsPage) {
    if (page) setSettingsPage(page);
    setDialog("settings");
  }
  useEffect(() => {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    const dark = window.matchMedia("(prefers-color-scheme: dark)");
    const root = document.documentElement;
    const apply = () => {
      root.dataset.theme = prefs.theme === "system" ? (dark.matches ? "dark" : "light") : prefs.theme;
    };
    apply();
    Object.assign(root.dataset, { font: prefs.font, width: prefs.width, motion: prefs.motion });
    dark.addEventListener("change", apply);
    return () => dark.removeEventListener("change", apply);
  }, [prefs]);

  /** A break or quiet hours suggestion that is on screen. */
  const [nudge, setNudge] = useState<"break" | "quiet" | null>(null);
  useEffect(() => {
    let since = Date.now();
    let quietSeen = false;
    const check = () => {
      const quiet = isQuiet(prefs, new Date());
      if (quiet && !quietSeen) setNudge("quiet");
      quietSeen = quiet;
      if (prefs.breakMinutes && Date.now() - since >= prefs.breakMinutes * 60_000) {
        since = Date.now();
        setNudge("break");
      }
    };
    setNudge(null);
    check();
    const timer = window.setInterval(check, 60_000);
    return () => window.clearInterval(timer);
  }, [prefs.breakMinutes, prefs.quietDays, prefs.quietFrom, prefs.quietTo]);
  // Zoomed in far, the sidebar would leave no room for the chat, so it is away until there is room again
  useEffect(() => {
    let narrow = false;
    const onResize = () => {
      if (window.innerWidth < 640 === narrow) return;
      narrow = !narrow;
      setSidebarOpen(!narrow);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const [railWidth, setRailWidth] = useState(() => sidebarWidth(localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY)));
  /** Null while the search box is closed. */
  const [searchQuery, setSearchQuery] = useState<string | null>(null);
  const [artifactOpen, setArtifactOpen] = useState(false);
  const [artifactTab, setArtifactTab] = useState<ArtifactTab>("scenes");

  const [prompt, setPrompt] = useState("");
  /** Chat whose request is running, or null. */
  const [busyChatId, setBusyChatId] = useState<string | null>(null);
  const [busyStep, setBusyStep] = useState("");
  const busyRef = useRef(false);
  const [sceneThreshold, setSceneThreshold] = useState(0.3);

  const [engine, setEngine] = useState<EngineCapabilities>({
    online: false,
    ffmpegAvailable: false,
    ffprobeAvailable: false,
    ytDlpAvailable: false,
    whisperAvailable: false,
    recommendedEncoder: "libx264",
    hwEncoders: [],
  });

  const [hwid, setHwid] = useState("win64-local-dev-hwid");
  const [accessToken, setAccessToken] = useState<string | null>(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [userLabel, setUserLabel] = useState<string | null>(() => localStorage.getItem(USER_STORAGE_KEY));
  const [userEmail, setUserEmail] = useState<string | null>(() => localStorage.getItem(EMAIL_STORAGE_KEY));
  const [userPlan, setUserPlan] = useState<string | null>(null);
  const [entitlements, setEntitlements] = useState<PlanEntitlements>(PLAN_ENTITLEMENTS.free);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [authStatus, setAuthStatus] = useState<string | null>(null);
  const [offlineBanner, setOfflineBanner] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  const [lang, setLangState] = useState(getLang);
  /** What the user is asked to confirm deleting. Only the id, because a running job may change it meanwhile. */
  const [deleting, setDeleting] = useState<{ kind: "chat" | "project"; id: string } | null>(null);
  const [dialog, setDialog] = useState<"settings" | "feedback" | null>(null);

  const [voices, setVoices] = useState<VoiceOption[]>(DEFAULT_VOICES);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [pickedModel, setPickedModel] = useState(() => localStorage.getItem(MODEL_STORAGE_KEY));
  // A model the server no longer offers counts as no choice
  const model = models.length === 0 || models.some((m) => m.id === pickedModel) ? pickedModel : null;
  const [effort, setEffort] = useState<Effort>(() => {
    const saved = localStorage.getItem(EFFORT_STORAGE_KEY);
    return saved === "low" || saved === "high" ? saved : "medium";
  });
  const [presets, setPresets] = useState<PresetOption[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState("");
  const [voiceId, setVoiceId] = useState("vi-VN-NamMinhNeural");
  const [voiceProvider, setVoiceProvider] = useState<"vbee" | "edge-tts">("edge-tts");
  const [voiceSpeed, setVoiceSpeed] = useState(1.0);
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
  const [voiceAudioUrl, setVoiceAudioUrl] = useState<string | null>(null);

  const [exportProgress, setExportProgress] = useState<number | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const [undoStack, setUndoStack] = useState<Array<{ scenes: SceneItem[]; scriptText: string }>>([]);
  const [redoStack, setRedoStack] = useState<Array<{ scenes: SceneItem[]; scriptText: string }>>([]);

  const endRef = useRef<HTMLDivElement>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const activeChat = activeProject.chats.find((c) => c.id === activeChatId) ?? firstChat(activeProject);
  const shownChatId = useRef(activeChat.id);
  shownChatId.current = activeChat.id;

  // Weather only flavours the greeting, and is looked up only once the user has picked a city
  const [mark, setMark] = useState(() => savedMark(localStorage.getItem(MARK_STORAGE_KEY)));
  const [weatherCity, setWeatherCity] = useState<WeatherCity | null>(() => {
    const saved = localStorage.getItem(WEATHER_CITY_STORAGE_KEY);
    return saved !== null && saved in WEATHER_CITIES ? (saved as WeatherCity) : null;
  });
  const [weather, setWeather] = useState<Weather>();
  useEffect(() => {
    if (!weatherCity) return;
    let current = true;
    const load = () =>
      fetchWeather(weatherCity).then(
        (w) => current && setWeather(w),
        () => current && setWeather(undefined),
      );
    load();
    const timer = window.setInterval(load, 30 * 60_000);
    return () => {
      current = false;
      window.clearInterval(timer);
    };
  }, [weatherCity]);

  // Back / forward through the chats opened in this session
  const [history, setHistory] = useState({
    entries: [{ projectId: activeProject.id, chatId: activeChat.id }],
    index: 0,
  });
  useEffect(() => {
    setHistory((h) => {
      const current = h.entries[h.index];
      if (current.projectId === activeProject.id && current.chatId === activeChat.id) return h;
      const entries = [...h.entries.slice(0, h.index + 1), { projectId: activeProject.id, chatId: activeChat.id }];
      return { entries, index: entries.length - 1 };
    });
  }, [activeProject.id, activeChat.id]);

  /** Nearest history entry in that direction whose chat still exists, or -1. */
  function historyTarget(dir: -1 | 1): number {
    for (let i = history.index + dir; i >= 0 && i < history.entries.length; i += dir) {
      const { projectId, chatId } = history.entries[i];
      const isCurrent = projectId === activeProject.id && chatId === activeChat.id;
      if (!isCurrent && projects.some((p) => p.id === projectId && p.chats.some((c) => c.id === chatId))) return i;
    }
    return -1;
  }

  function navigateHistory(dir: -1 | 1) {
    const index = historyTarget(dir);
    if (index < 0) return;
    setHistory((h) => ({ ...h, index }));
    handleSelectChat(history.entries[index].projectId, history.entries[index].chatId);
  }

  // Persist projects to localStorage & Tauri disk
  useEffect(() => {
    try {
      localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
    } catch {
      // ignore storage quota errors
    }
    import("@tauri-apps/api/core")
      .then(({ invoke }) =>
        invoke("save_local_project", {
          id: activeProject.id,
          payloadJson: JSON.stringify(activeProject, null, 2),
        }),
      )
      .catch(() => {});
  }, [projects, activeProject]);

  async function probeEngine() {
    try {
      const r = await fetch(`${LOCAL_ENGINE}/health`, { signal: AbortSignal.timeout(1500) });
      if (r.ok) {
        const data = (await r.json()) as {
          ffmpeg_available?: boolean;
          ffprobe_available?: boolean;
          yt_dlp_available?: boolean;
          whisper_available?: boolean;
          recommended_encoder?: string;
          hw_encoders?: string[];
        };
        setEngine({
          online: true,
          ffmpegAvailable: Boolean(data.ffmpeg_available),
          ffprobeAvailable: Boolean(data.ffprobe_available),
          ytDlpAvailable: Boolean(data.yt_dlp_available),
          whisperAvailable: Boolean(data.whisper_available),
          recommendedEncoder: data.recommended_encoder ?? "libx264",
          hwEncoders: data.hw_encoders ?? [],
        });
        return;
      }
    } catch {
      // ignore
    }
    setEngine((prev) => ({ ...prev, online: false }));
  }

  function signOut() {
    for (const key of [TOKEN_STORAGE_KEY, REFRESH_STORAGE_KEY, USER_STORAGE_KEY, EMAIL_STORAGE_KEY]) localStorage.removeItem(key);
    setAccessToken(null);
    setUserLabel(null);
    setUserEmail(null);
    setUserPlan(null);
    setEntitlements(PLAN_ENTITLEMENTS.free);
    setQuota(null);
    setAuthStatus(null);
  }

  /** Calls the API as the signed-in user, renewing the one-hour access token when it has expired. */
  async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
    const send = () =>
      fetch(`${API_BASE}${path}`, {
        ...init,
        headers: { ...init.headers, "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem(TOKEN_STORAGE_KEY)}` },
      });
    if (!localStorage.getItem(TOKEN_STORAGE_KEY)) throw new Error(t("Hãy đăng nhập để dùng tính năng này.", "Sign in to use this feature."));
    const res = await send();
    if (res.status !== 401) return res;
    const renewed = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: localStorage.getItem(REFRESH_STORAGE_KEY) ?? "" }),
    });
    if (renewed.status === 400 || renewed.status === 401) {
      signOut();
      throw new Error(t("Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.", "Your session has expired. Please sign in again."));
    }
    const { access_token } = await readJson<{ access_token: string }>(renewed, t("Không thể gia hạn phiên đăng nhập", "Could not renew the session"));
    localStorage.setItem(TOKEN_STORAGE_KEY, access_token);
    setAccessToken(access_token);
    return send();
  }

  async function api<T>(path: string, init?: RequestInit): Promise<T> {
    return readJson<T>(await apiFetch(path, init), t("Không thực hiện được", "That did not work"));
  }

  /** Asks the server each time, so a changed plan counts at once and an unreachable server means no. */
  async function currentPlan(): Promise<PlanEntitlements> {
    const data = await readJson<{
      plan: string;
      entitlements: PlanEntitlements;
      quota: Quota;
    }>(await apiFetch("/auth/entitlements"), t("Không thể kiểm tra gói dịch vụ", "Could not check your plan"));
    setUserPlan(data.plan);
    setEntitlements(data.entitlements);
    setQuota(data.quota);
    return data.entitlements;
  }

  async function fetchEntitlements() {
    await currentPlan().catch(() => {}); // only refreshes what is shown
  }

  function rememberEmail(email: string) {
    localStorage.setItem(EMAIL_STORAGE_KEY, email);
    setUserEmail(email);
  }

  async function fetchEmail() {
    const { user } = await readJson<{ user: { email: string } }>(await apiFetch("/auth/me"), "GET /auth/me");
    rememberEmail(user.email);
  }

  async function sendFeedback(category: FeedbackCategory, message: string): Promise<string> {
    try {
      const init = {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          scope: "desktop",
          subject: `Desktop ${APP_VERSION}: ${message.split("\n")[0].slice(0, 120)}`,
          message,
          email: userEmail ?? undefined,
        }),
      };
      const res = await (accessToken ? apiFetch("/feedback", init) : fetch(`${API_BASE}/feedback`, init));
      const { feedback } = await readJson<{ feedback: { id: string } }>(res, t("Không thể gửi góp ý", "Could not send the feedback"));
      return feedback.id;
    } catch (err) {
      throw new Error(errorText(err));
    }
  }

  function changeLang(next: LangCode) {
    setLang(next);
    setLangState(next);
    setProjects((prev) => prev.map(localizeProject));
    for (const setText of [setAuthStatus, setOfflineBanner, setVoiceStatus, setExportStatus]) {
      setText((text) => text && retranslate(text));
    }
    setBusyStep(retranslate);
  }

  async function checkSystem() {
    const res = await fetch(`${API_BASE}/public/system`);
    if (!res.ok) return;
    const system = (await res.json()) as PublicSystemInfo;
    if (system.maintenance_mode) setOfflineBanner(t("Máy chủ đang bảo trì. Các tính năng cần đăng nhập tạm thời không dùng được.", "The server is under maintenance. Features that need an account are unavailable for now."));
    else if (isOlderVersion(APP_VERSION, system.min_desktop_version)) {
      setOfflineBanner(t(`Phiên bản ${APP_VERSION} đã cũ. Hãy cập nhật lên bản ${system.min_desktop_version} trở lên.`, `Version ${APP_VERSION} is out of date. Update to ${system.min_desktop_version} or later.`));
    } else if (system.announcement.enabled) setOfflineBanner(t(system.announcement.text_vi, system.announcement.text_en) || null);
  }

  useEffect(() => {
    probeEngine();
    const timer = window.setInterval(probeEngine, 8000);
    import("@tauri-apps/api/core")
      .then(({ invoke }) => invoke<string>("get_machine_hwid"))
      .then((id) => {
        if (id) setHwid(id);
      })
      .catch(() => {});

    checkSystem().catch(() => {});

    fetch(`${API_BASE}/ai/voices`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items?: VoiceOption[] } | null) => {
        if (d?.items?.length) setVoices(d.items);
      })
      .catch(() => {});

    fetch(`${API_BASE}/ai/presets`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items?: PresetOption[] } | null) => {
        if (d?.items?.length) setPresets(d.items);
      })
      .catch(() => {});

    if (accessToken) {
      // One after the other: both may need to renew the access token, and a refresh token works once
      fetchEntitlements().then(fetchEmail).catch(() => {});
    }
    return () => window.clearInterval(timer);
  }, []);

  // The app may start before the server, so ask again until it answers with models
  useEffect(() => {
    if (models.length) return;
    const load = () =>
      fetch(`${API_BASE}/ai/models`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { items?: ModelOption[] } | null) => {
          if (d?.items?.length) setModels(d.items);
        })
        .catch(() => {});
    load();
    const timer = window.setInterval(load, 15_000);
    return () => window.clearInterval(timer);
  }, [models.length]);

  useEffect(() => {
    if (prefs.scrollOnSend) endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeChat?.messages.length]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(railWidth));
  }, [railWidth]);

  // Keyboard shortcuts for New session, Search, Settings and Undo / Redo
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === ",") {
        e.preventDefault();
        setDialog("settings");
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && ["n", "k"].includes(e.key.toLowerCase())) {
        e.preventDefault(); // the web view would open a window of its own
        if (e.repeat || dialog || deleting) return;
        if (e.key.toLowerCase() === "n") handleNewChat();
        else {
          setSidebarOpen(true);
          setSearchQuery((query) => query ?? "");
          requestAnimationFrame(() => document.getElementById("sidebar-search")?.focus());
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function pushUndoSnapshot() {
    setUndoStack((prev) => [...prev.slice(-19), { scenes: activeChat.scenes, scriptText: activeChat.scriptText }]);
    setRedoStack([]);
  }

  function handleUndo() {
    if (undoStack.length === 0) return;
    const snap = undoStack[undoStack.length - 1];
    setRedoStack((prev) => [...prev, { scenes: activeChat.scenes, scriptText: activeChat.scriptText }]);
    setUndoStack((prev) => prev.slice(0, -1));
    updateActiveChat((c) => ({ ...c, scenes: snap.scenes, scriptText: snap.scriptText }));
  }

  function handleRedo() {
    if (redoStack.length === 0) return;
    const snap = redoStack[redoStack.length - 1];
    setUndoStack((prev) => [...prev, { scenes: activeChat.scenes, scriptText: activeChat.scriptText }]);
    setRedoStack((prev) => prev.slice(0, -1));
    updateActiveChat((c) => ({ ...c, scenes: snap.scenes, scriptText: snap.scriptText }));
  }

  function updateActiveChat(updater: (chat: ProjectChat) => ProjectChat) {
    setProjects((prev) => patchChat(prev, activeChat.id, updater));
  }

  /** Saves projects after a chat was moved, archived or deleted, and opens another chat if the shown one is gone. */
  function applyChatChange(next: StudioProject[]) {
    const kept = withOpenChat(next, (p) => blankChat(`chat_${Date.now()}_${p.id}`, p.id));
    setProjects(kept);
    const home = kept.find((p) => p.chats.some((c) => c.id === activeChat.id && (!c.archived || activeChat.archived)));
    if (home?.id === activeProject.id) return;
    setActiveProjectId(home?.id ?? activeProject.id);
    setActiveChatId(home ? activeChat.id : firstChat(kept.find((p) => p.id === activeProject.id)!).id);
    setUndoStack([]);
    setRedoStack([]);
  }

  const chatActions: ChatActions = {
    onPatchChat: (chatId, patch) => setProjects((prev) => patchChat(prev, chatId, (c) => ({ ...c, ...patch }))),
    onArchiveChat: (chatId, archived) => applyChatChange(patchChat(projects, chatId, (c) => ({ ...c, archived, pinned: false }))),
    onMoveChat: (chatId, projectId) => applyChatChange(takeChat(projects, chatId, projectId)),
    onDeleteChat: (id) => setDeleting({ kind: "chat", id }),
  };

  function handleSelectChat(projectId: string, chatId: string) {
    const targetProject = projects.find((p) => p.id === projectId);
    setActiveProjectId(projectId);
    setActiveChatId(chatId);
    setProjects((prev) => patchChat(prev, chatId, (c) => (c.unread ? { ...c, unread: false } : c)));
    setUndoStack([]);
    setRedoStack([]);
    if (targetProject && !targetProject.online) {
      setOfflineBanner(
        t(`Máy chủ "${targetProject.serverLabel}" của dự án "${targetProject.name}" đang Offline. Bạn vẫn có thể xem lại lịch sử nhưng không thể chạy Local Engine trên dự án này.`, `The server "${targetProject.serverLabel}" of the project "${targetProject.name}" is offline. You can still read its history, but not run the Local Engine on it.`),
      );
    } else {
      setOfflineBanner(null);
    }
  }

  function handleNewChat() {
    const newId = `chat_${Date.now()}`;
    const newChat: ProjectChat = {
      ...blankChat(newId, activeProject.id),
      videoPath: activeChat.videoPath,
      scenes: activeChat.scenes,
      dialogue: activeChat.dialogue,
    };
    setProjects((prev) =>
      prev.map((p) => (p.id === activeProject.id ? { ...p, chats: [newChat, ...p.chats] } : p)),
    );
    setActiveChatId(newId);
    setOfflineBanner(null);
  }

  function projectLimitReached(): boolean {
    if (projects.length < entitlements.maxProjects) return false;
    setOfflineBanner(t(`Gói hiện tại cho tối đa ${entitlements.maxProjects} dự án. Hãy xoá bớt dự án hoặc nâng cấp gói.`, `Your plan allows up to ${entitlements.maxProjects} projects. Delete one or upgrade your plan.`));
    return true;
  }

  function handleNewProject() {
    if (projectLimitReached()) return;
    const pid = `prj_${Date.now().toString(36)}`;
    const cid = `chat_${Date.now().toString(36)}`;
    const created: StudioProject = {
      id: pid,
      name: t(`Dự án ${projects.length + 1}`, `Project ${projects.length + 1}`),
      serverLabel: "Local Workstation",
      online: true,
      chats: [
        {
          id: cid,
          title: t("Phiên khởi tạo mới", "New session"),
          updatedAt: t("Vừa xong", "Just now"),
          videoPath: "",
          youtubeUrl: "",
          messages: [],
          scenes: [],
          scriptText: "",
          tone: "cinematic",
          language: "vi",
          targetDurationSec: 90,
          exportSettings: { ...DEFAULT_EXPORT, outputPath: `${pid}_final.mp4` },
        },
      ],
    };
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(pid);
    setActiveChatId(cid);
    setOfflineBanner(null);
  }

  function handleDeleteProject(projectId: string) {
    if (projects.length <= 1) return;
    const remaining = projects.filter((p) => p.id !== projectId);
    setProjects(remaining);
    if (activeProjectId === projectId) {
      setActiveProjectId(remaining[0].id);
      setActiveChatId(firstChat(remaining[0]).id);
    }
    import("@tauri-apps/api/core")
      .then(({ invoke }) => invoke("delete_local_project", { id: projectId }))
      .catch(() => {});
  }

  function handleExportEsproj() {
    const manifest = {
      schema_version: "1.0.0",
      id: activeProject.id,
      title: activeProject.name,
      server_label: activeProject.serverLabel,
      video_path: activeChat.videoPath,
      youtube_url: activeChat.youtubeUrl || null,
      scenes: activeChat.scenes,
      dialogue: activeChat.dialogue,
      script_text: activeChat.scriptText,
      voice: { provider: voiceProvider, voice_id: voiceId, speed: voiceSpeed },
      export_settings: activeChat.exportSettings ?? DEFAULT_EXPORT,
      updated_at: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeProject.id}.esproj`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice(t(`Đang lưu ${a.download} vào thư mục Downloads của bạn.`, `Saving ${a.download} to your Downloads folder.`));
  }

  function handleImportEsproj(jsonText: string) {
    if (projectLimitReached()) return;
    try {
      const m = JSON.parse(jsonText) as {
        title?: string;
        video_path?: string;
        youtube_url?: string;
        scenes?: SceneItem[];
        dialogue?: DialogueLine[];
        script_text?: string;
      };
      const pid = `prj_imp_${Date.now().toString(36)}`; // never the id in the file: that project may still be here
      const cid = `chat_imp_${Date.now().toString(36)}`;
      const imported: StudioProject = {
        id: pid,
        name: m.title || t("Dự án đã nhập", "Imported .esproj"),
        serverLabel: "Local Workstation",
        online: true,
        chats: [
          {
            id: cid,
            title: t("Timeline đã nhập", "Imported timeline"),
            updatedAt: t("Vừa nhập", "Just imported"),
            videoPath: m.video_path ?? "",
            youtubeUrl: m.youtube_url ?? "",
            messages: [],
            scenes: Array.isArray(m.scenes) ? m.scenes : [],
            dialogue: Array.isArray(m.dialogue) ? m.dialogue : undefined,
            scriptText: m.script_text ?? "",
            tone: "cinematic",
            language: "vi",
            targetDurationSec: 90,
            exportSettings: { ...DEFAULT_EXPORT, outputPath: `${pid}_final.mp4` },
          },
        ],
      };
      setProjects((prev) => [imported, ...prev]);
      setActiveProjectId(pid);
      setActiveChatId(cid);
    } catch {
      setOfflineBanner(t("File dự án không hợp lệ.", "This is not a valid project file."));
    }
  }

  function changeWeatherCity(city: WeatherCity | null) {
    if (city) localStorage.setItem(WEATHER_CITY_STORAGE_KEY, city);
    else localStorage.removeItem(WEATHER_CITY_STORAGE_KEY);
    setWeather(undefined);
    setWeatherCity(city);
  }

  function changeModel(id: string | null) {
    if (id) localStorage.setItem(MODEL_STORAGE_KEY, id);
    else localStorage.removeItem(MODEL_STORAGE_KEY);
    setPickedModel(id);
  }

  function changeMark(next: Mark) {
    localStorage.setItem(MARK_STORAGE_KEY, next);
    setMark(next);
  }

  function openStudio(tab: ArtifactTab) {
    setArtifactTab(tab);
    setArtifactOpen(true);
  }

  /** Scenes, dialogue and voiceover belong to one film, so another film starts without them. */
  function setVideoPath(path: string) {
    if (path === activeChat.videoPath) return;
    setUndoStack([]);
    setRedoStack([]);
    updateActiveChat((c) => ({ ...c, videoPath: path, durationMs: undefined, scenes: [], dialogue: undefined, narration: undefined }));
  }

  /** Runs one studio step at a time; a second click must not charge or render twice. */
  async function runStep(step: string, work: () => Promise<unknown>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusyChatId(activeChat.id);
    setBusyStep(step);
    setOfflineBanner(null);
    try {
      await work();
    } catch (err) {
      setOfflineBanner(errorText(err));
    } finally {
      busyRef.current = false;
      setBusyChatId(null);
      setBusyStep("");
      void announceDone(prefs);
    }
  }

  async function pickVideoFile() {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const picked = await invoke<string | null>("pick_video_file", { title: t("Chọn video nguồn", "Choose a source video") });
      if (picked) {
        setVideoPath(picked);
      }
    } catch {
      // The browser preview has no file dialog, so offer the path field instead
      openStudio("scenes");
    }
  }

  /** Downloads the film, because scenes and exports are made from a local file. */
  async function ingestYoutube() {
    const url = (activeChat.youtubeUrl ?? "").trim();
    if (!url) throw new Error(t("Hãy dán link YouTube trước.", "Paste a YouTube link first."));
    if (!(await currentPlan()).youtubeIngest) throw new Error(t("Gói Free chưa gồm tải từ YouTube. Hãy nâng cấp lên gói Plus trở lên.", "The Free plan does not include YouTube downloads. Upgrade to Plus or higher."));
    const data = await readJson<{
      title?: string;
      duration_ms?: number;
      local_path: string;
      chapters: Array<{ start_time: number; end_time: number; title: string }>;
    }>(await engineFetch("/projects/ingest/youtube", { url, download: true }), t("Không thể tải video YouTube", "Could not download the YouTube video"));
    setUndoStack([]);
    setRedoStack([]);
    updateActiveChat((c) => ({
      ...c,
      title: data.title && !c.renamed ? data.title.slice(0, 38) : c.title,
      durationMs: data.duration_ms,
      videoPath: data.local_path,
      dialogue: undefined,
      narration: undefined,
      scenes: data.chapters.map((ch, idx) => ({
        index: idx + 1,
        start_ms: Math.round(ch.start_time * 1000),
        end_ms: Math.round(ch.end_time * 1000),
        summary: ch.title,
        selected: true,
      })),
    }));
  }

  /** Counts this computer against the plan's workstations. Registering it again changes nothing. */
  async function registerDevice(): Promise<string | null> {
    const res = await apiFetch("/auth/devices/register", {
      method: "POST",
      body: JSON.stringify({
        hwid,
        device_name: "Erlang Shen Desktop",
        platform: "windows",
        arch: "x64",
        app_version: `v${APP_VERSION}`,
      }),
    });
    if (res.ok) return null;
    const { code } = (await res.json().catch(() => ({}))) as { code?: string };
    if (code === "HWID_BANNED") return t("Máy này đã bị khoá. Hãy liên hệ hỗ trợ.", "This computer has been blocked. Please contact support.");
    if (code === "WORKSTATION_LIMIT_REACHED") return t("Gói của bạn đã dùng hết số máy. Hãy gỡ một máy trong Portal hoặc nâng cấp gói.", "Your plan has no computers left. Remove one in the Portal or upgrade your plan.");
    return t(`Không thể đăng ký máy này (HTTP ${res.status})`, `Could not register this computer (HTTP ${res.status})`);
  }

  async function startDesktopLogin() {
    setAuthStatus(t("Đang mở trình duyệt...", "Opening your browser..."));
    try {
      const res = await fetch(`${API_BASE}/auth/desktop/flow`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ device_name: "Erlang Shen Desktop", platform: "windows", hwid }),
      });
      const data = await readJson<{ flow_id: string; poll_token: string }>(res, t("Không thể bắt đầu đăng nhập", "Could not start signing in"));
      await openExternal(`${WEB_BASE}/?desktop_flow=${encodeURIComponent(data.flow_id)}`);
      setAuthStatus(t("Chờ xác nhận trình duyệt...", "Waiting for your browser..."));

      for (let i = 0; i < 100; i++) { // the server keeps a request for 5 minutes
        await new Promise((r) => setTimeout(r, 3000));
        const poll = await fetch(
          `${API_BASE}/auth/desktop/flow/${encodeURIComponent(data.flow_id)}/status?poll_token=${encodeURIComponent(data.poll_token)}`,
        );
        if (!poll.ok) continue;
        const st = (await poll.json()) as {
          status: string;
          access_token?: string;
          refresh_token?: string;
          user?: { email: string; display_name?: string };
        };
        if (st.status === "authorized" && st.access_token) {
          localStorage.setItem(TOKEN_STORAGE_KEY, st.access_token);
          localStorage.setItem(REFRESH_STORAGE_KEY, st.refresh_token ?? "");
          setAccessToken(st.access_token);
          const plan = await currentPlan();
          const refusal = plan.maxWorkstations > 0 ? await registerDevice() : null;
          const label = st.user?.display_name || st.user?.email || "Authenticated";
          localStorage.setItem(USER_STORAGE_KEY, label);
          setUserLabel(label);
          if (st.user?.email) rememberEmail(st.user.email);
          // The free plan has no workstation licence, but its AI features still work
          setAuthStatus(plan.maxWorkstations === 0 ? t("Đã đăng nhập · gói Free", "Signed in · Free plan") : (refusal ?? t("Đã kích hoạt máy này", "This computer is activated")));
          return;
        }
        if (st.status === "denied" || st.status === "expired") {
          setAuthStatus(st.status === "denied" ? t("Bạn đã từ chối đăng nhập trên web.", "You declined the sign-in on the web.") : t("Yêu cầu đăng nhập đã hết hạn.", "The sign-in request has expired."));
          return;
        }
      }
      setAuthStatus(t("Yêu cầu đăng nhập đã hết hạn.", "The sign-in request has expired."));
    } catch (err) {
      setAuthStatus(errorText(err));
    }
  }

  async function runSceneBreakdown(): Promise<SceneItem[]> {
    if (!activeChat.videoPath) throw new Error(t("Hãy chọn video nguồn trong Studio trước.", "Choose a source video in Studio first."));
    const data = await readJson<{ scenes: Array<Omit<SceneItem, "selected">>; duration_ms: number }>(
      await engineFetch(`/projects/${activeProject.id}/scenes`, {
        video_path: activeChat.videoPath,
        threshold: sceneThreshold,
      }),
      t("Không thể tách cảnh", "Could not detect scenes"),
    );
    const scenes = data.scenes.map((s) => ({ ...s, selected: true }));
    pushUndoSnapshot();
    // The recordings belong to the previous scenes
    updateActiveChat((c) => ({ ...c, scenes, durationMs: data.duration_ms, narration: undefined }));
    return scenes;
  }

  /** Waits for an engine job. Polls instead of using EventSource, which cannot send the engine token header. */
  async function waitForJob<T extends { status: string; progress_pct: number; error?: string }>(
    jobId: string,
    onProgress: (job: T) => void,
  ): Promise<T> {
    let failures = 0;
    while (failures < 5) {
      try {
        const res = await engineFetch(`/jobs/${jobId}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const job = (await res.json()) as T;
        failures = 0;
        if (job.status === "completed" || job.status === "failed") return job;
        onProgress(job);
      } catch {
        failures += 1;
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error(t("Mất kết nối với Local Engine khi đang xử lý.", "Lost the connection to the Local Engine while it was working."));
  }

  /** Reads a subtitle file, or listens to the film on this computer when none is given. */
  async function loadDialogue(subtitlePath?: string): Promise<DialogueLine[]> {
    const videoPath = activeChat.videoPath;
    if (!videoPath) throw new Error(t("Hãy chọn video nguồn trước.", "Choose a source video first."));
    const reply = await readJson<{ segments?: DialogueLine[]; job_id?: string }>(
      await engineFetch(`/projects/${activeProject.id}/transcribe`, {
        video_path: videoPath,
        srt_path: subtitlePath,
        async_job: !subtitlePath,
      }),
      t("Không thể đọc lời thoại", "Could not read the dialogue"),
    );
    let lines = reply.segments;
    if (reply.job_id) {
      type Job = { status: string; progress_pct: number; error?: string; result?: { segments: DialogueLine[] } };
      const job = await waitForJob<Job>(reply.job_id, (j) => setBusyStep(t(`Đang nghe lời thoại... ${j.progress_pct}%`, `Listening to the dialogue... ${j.progress_pct}%`)));
      if (!job.result) throw new Error(job.error ?? t("Không thể nhận dạng lời thoại", "Could not recognise the dialogue"));
      lines = job.result.segments;
    }
    const dialogue = lines ?? [];
    updateActiveChat((c) => (c.videoPath === videoPath ? { ...c, dialogue } : c));
    return dialogue;
  }

  async function importSubtitles() {
    const { invoke } = await import("@tauri-apps/api/core");
    const picked = await invoke<string | null>("pick_subtitle_file", { title: t("Chọn phụ đề", "Choose subtitles") });
    if (picked) await loadDialogue(picked);
  }

  /** Writes the script, first finding the scenes and the dialogue it is based on if that has not been done. */
  async function generateScript(customPrompt = "") {
    await currentPlan(); // listening to a long film takes minutes, so find out first whether the user is signed in
    setBusyStep(t("Đang tách cảnh...", "Detecting scenes..."));
    const allScenes = activeChat.scenes.length ? activeChat.scenes : await runSceneBreakdown();
    const scenes = allScenes.filter((s) => s.selected);
    if (!scenes.length) throw new Error(t("Hãy chọn ít nhất một cảnh.", "Select at least one scene."));
    let dialogue = activeChat.dialogue;
    let dialogueProblem: string | null = null;
    if (!dialogue && activeChat.videoPath) {
      setBusyStep(t("Đang nghe lời thoại...", "Listening to the dialogue..."));
      // A film without sound or recognizer can still get a script from the scene notes and the request
      dialogue = await loadDialogue().catch((err) => {
        dialogueProblem = errorText(err);
        return undefined;
      });
    }
    setBusyStep(t("Đang viết kịch bản...", "Writing the script..."));
    const res = await apiFetch("/ai/script/generate", {
      method: "POST",
      body: JSON.stringify({
        project_title: activeProject.name,
        language: activeChat.language ?? "vi",
        tone: activeChat.tone ?? "cinematic",
        target_duration_sec: activeChat.targetDurationSec ?? 90,
        preset_id: selectedPresetId || undefined,
        model: model ?? undefined,
        effort,
        scenes: scenes.map((s) => ({
          index: s.index,
          start_ms: s.start_ms,
          end_ms: s.end_ms,
          summary: s.summary.slice(0, 1000),
          transcript: sceneDialogue(s, dialogue),
        })),
        custom_prompt: [prefs.instructions.trim(), customPrompt].filter(Boolean).join("\n\n").slice(0, 4000),
      }),
    });
    const data = await readJson<{
      full_script: string;
      lines: Array<{ scene_index: number }>;
      credits_used: number;
      provider: string;
      model: string;
    }>(res, t("Không thể viết kịch bản", "Could not write the script"));
    pushUndoSnapshot();
    // The film is cut to the scenes the script talks about
    const chosen = new Set(data.lines.map((l) => l.scene_index));
    updateActiveChat((c) => ({
      ...c,
      scriptText: data.full_script,
      narration: undefined, // a voiceover of the previous script must not end up in the export
      scenes: allScenes.map((s) => ({ ...s, selected: chosen.has(s.index) })),
    }));
    fetchEntitlements();
    return { ...data, sceneCount: scenes.length, dialogueProblem: dialogueProblem as string | null };
  }

  async function synthesizeVoice() {
    if (!activeChat.scriptText.trim()) throw new Error(t("Hãy viết kịch bản trước khi tạo giọng đọc.", "Write a script before creating a voiceover."));
    setVoiceStatus(t("Đang tạo giọng đọc...", "Creating the voiceover..."));
    setVoiceAudioUrl(null);
    const byScene = narrationByScene(activeChat.scriptText, activeChat.scenes);
    try {
      const { audio_data_url, parts: recordings } = await readJson<{ audio_data_url: string; parts: string[] }>(
        await apiFetch("/ai/voice/synthesize", {
          method: "POST",
          body: JSON.stringify({
            ...(byScene ? { parts: byScene.map((p) => p.text) } : { text: activeChat.scriptText }),
            provider: voiceProvider,
            voice_id: voiceId,
            speed: voiceSpeed,
          }),
        }),
        t("Không thể tạo giọng đọc", "Could not create the voiceover"),
      );
      setVoiceAudioUrl(audio_data_url);
      fetchEntitlements();
      // The export runs in the local engine, which needs the voiceover as files
      const save = async (audio: string) =>
        readJson<{ audio_path: string; duration_ms: number }>(
          await engineFetch(`/projects/${activeProject.id}/narration`, { audio_data_url: audio }),
          t("Không thể lưu giọng đọc", "Could not save the voiceover"),
        );
      if (!byScene) {
        const saved = await save(audio_data_url);
        updateActiveChat((c) => ({ ...c, narration: { path: saved.audio_path, durationMs: saved.duration_ms } }));
        setVoiceStatus(
          t(
            `Sẵn sàng (${(saved.duration_ms / 1000).toFixed(1)}s), nhưng sẽ đọc liền từ đầu phim. Để lời khớp từng cảnh, hãy viết mỗi cảnh đã chọn một đoạn, cách nhau một dòng trống, rồi tạo lại giọng đọc.`,
            `Ready (${(saved.duration_ms / 1000).toFixed(1)}s), but it will play in one go from the start of the film. To match the scenes, write one paragraph per selected scene with a blank line between them, then create the voiceover again.`,
          ),
        );
        return;
      }
      const parts: NarrationPart[] = [];
      for (const [i, { scene }] of byScene.entries()) {
        const saved = await save(recordings[i]);
        parts.push({ scene: scene.index, path: saved.audio_path, durationMs: saved.duration_ms });
      }
      const seconds = (parts.reduce((sum, p) => sum + p.durationMs, 0) / 1000).toFixed(1);
      updateActiveChat((c) => ({ ...c, narration: { parts, durationMs: parts.reduce((sum, p) => sum + p.durationMs, 0) } }));
      // Recordings end in up to a second of silence, which the export removes
      const tooLong = byScene.filter(({ scene }, i) => parts[i].durationMs - 1000 > scene.end_ms - scene.start_ms).map(({ scene }) => scene.index);
      setVoiceStatus(
        t(`Sẵn sàng (${seconds}s) · mỗi đoạn sẽ vang lên khi cảnh của nó bắt đầu`, `Ready (${seconds}s) · each paragraph is spoken when its scene starts`) +
          (tooLong.length
            ? t(`. Lời dài hơn cảnh ${tooLong.join(", ")}, nên đoạn sau sẽ vào trễ; hãy rút gọn nếu cần.`, `. The text is longer than scene ${tooLong.join(", ")}, so what follows starts late; shorten it if needed.`)
            : ""),
      );
    } catch (err) {
      setVoiceStatus(errorText(err));
      throw err;
    }
  }

  async function exportVideo() {
    const clips = activeChat.scenes
      .filter((s) => s.selected)
      .map((s) => ({
        start_ms: s.start_ms,
        end_ms: s.end_ms,
        narration_path: activeChat.narration?.parts?.find((p) => p.scene === s.index)?.path,
      }));
    if (!engine.online || !activeChat.videoPath || clips.length === 0) {
      setExportProgress(null);
      setExportStatus(
        !engine.online ? t("Local Engine đang Offline.", "The Local Engine is offline.") : !activeChat.videoPath ? t("Chưa chọn video nguồn.", "No source video selected.") : t("Chưa chọn cảnh nào.", "No scene selected."),
      );
      return;
    }
    const cfg = activeChat.exportSettings ?? DEFAULT_EXPORT;
    setExportProgress(null);
    setExportStatus(t("Đang kiểm tra gói dịch vụ...", "Checking your plan..."));
    const plan = await currentPlan();
    const refusal = exportRefusal(plan, cfg.resolution) ?? (await registerDevice());
    if (refusal) throw new Error(refusal);
    setExportProgress(0);
    setExportStatus(t("Đang khởi tạo FFmpeg render job...", "Starting the FFmpeg render job..."));
    const res = await engineFetch(`/projects/${activeProject.id}/export`, {
      source_path: activeChat.videoPath,
      output_path: cfg.outputPath || `${activeProject.id}_final.mp4`,
      resolution: cfg.resolution,
      audio_path: activeChat.narration?.path,
      audio_ducking: cfg.audioDucking,
      narration_volume: cfg.narrationVolume,
      prefer_hwaccel: plan.hardwareAcceleration,
      async_job: true,
      clips,
    });
    const data = (await res.json().catch(() => ({}))) as {
      job_id?: string;
      detail?: unknown;
    };
    if (!res.ok || !data.job_id) {
      setExportProgress(null);
      // Validation errors carry a list of objects rather than a message
      setExportStatus(typeof data.detail === "string" ? data.detail : t("Export thất bại: kiểm tra lại đường dẫn và cảnh đã chọn", "Export failed: check the path and the selected scenes"));
      return;
    }
    type Job = { status: string; progress_pct: number; output_path?: string; encoder?: string; error?: string };
    const job = await waitForJob<Job>(data.job_id, (j) => {
      setExportProgress(j.progress_pct);
      setExportStatus(t(`Đang render (${j.encoder})... ${j.progress_pct}%`, `Rendering (${j.encoder})... ${j.progress_pct}%`));
    });
    if (job.status === "failed") throw new Error(t(`Lỗi FFmpeg: ${job.error ?? "không rõ"}`, `FFmpeg error: ${job.error ?? "unknown"}`));
    setExportProgress(100);
    setExportStatus(t(`Hoàn tất (${job.encoder}): ${job.output_path}`, `Done (${job.encoder}): ${job.output_path}`));
  }

  async function pickOutputPath() {
    const { invoke } = await import("@tauri-apps/api/core");
    const current = (activeChat.exportSettings ?? DEFAULT_EXPORT).outputPath.split(/[\\/]/).pop();
    const picked = await invoke<string | null>("pick_save_path", {
      title: t("Chọn nơi lưu video", "Choose where to save the video"),
      defaultName: current || "erlang_shen_final.mp4",
    });
    if (picked) updateActiveChat((c) => ({ ...c, exportSettings: { ...(c.exportSettings ?? DEFAULT_EXPORT), outputPath: picked } }));
  }

  function moveScene(index: number, dir: -1 | 1) {
    if (!entitlements.timelineEdit) {
      setOfflineBanner(t("Sắp xếp lại cảnh cần gói Pro trở lên.", "Reordering scenes needs the Pro plan or higher."));
      return;
    }
    const arr = [...activeChat.scenes];
    const pos = arr.findIndex((s) => s.index === index);
    const target = pos + dir;
    if (pos < 0 || target < 0 || target >= arr.length) return;
    pushUndoSnapshot();
    const [item] = arr.splice(pos, 1);
    arr.splice(target, 0, item);
    updateActiveChat((c) => ({ ...c, scenes: arr }));
  }

  async function handleSend(textOverride?: string) {
    const text = (textOverride ?? prompt).trim();
    if (!text || busyRef.current) return;
    busyRef.current = true;
    setPrompt("");
    setBusyStep("");
    setBusyChatId(activeChat.id);

    const userMsg: ChatMessage = {
      id: `m_u_${Date.now()}`,
      role: "user",
      content: text,
      timestamp: new Date().toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }),
    };
    updateActiveChat((c) => ({
      ...c,
      title: c.messages.length === 0 && !c.renamed ? text.slice(0, 34) : c.title,
      messages: [...c.messages, userMsg],
    }));

    try {
      const intent = readIntent(text);
      if (intent === "scenes") {
        const scenes = await runSceneBreakdown();
        const reply: ChatMessage = {
          id: `m_a_${Date.now()}`,
          role: "assistant",
          content: t(`Tôi đã tách **${activeProject.name}** thành ${scenes.length} cảnh. Mở Studio để chọn, sắp xếp hoặc chỉnh sửa từng cảnh.`, `I split **${activeProject.name}** into ${scenes.length} scenes. Open Studio to select, reorder or edit them.`),
          timestamp: new Date().toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }),
          artifactCard: { title: t("Tách cảnh", "Scenes"), subtitle: t(`${scenes.length} cảnh`, `${scenes.length} scenes`), tab: "scenes" },
        };
        updateActiveChat((c) => ({ ...c, messages: [...c.messages, reply] }));
        setArtifactTab("scenes");
        setArtifactOpen(true);
      } else if (intent === "dialogue") {
        const lines = await loadDialogue();
        const reply: ChatMessage = {
          id: `m_a_${Date.now()}`,
          role: "assistant",
          content: lines.length
            ? t(`Tôi đã nghe phim và ghi lại ${lines.length} câu thoại. Lời thoại hiện dưới từng cảnh và sẽ được dùng khi viết kịch bản.`, `I listened to the film and wrote down ${lines.length} lines. They appear under each scene and will be used for the script.`)
            : t("Tôi không nghe thấy lời thoại nào trong phim. Hãy ghi chú nội dung từng cảnh để kịch bản bám sát phim.", "I heard no dialogue in the film. Add a note to each scene so that the script stays close to it."),
          timestamp: new Date().toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }),
          artifactCard: { title: t("Lời thoại", "Dialogue"), subtitle: t(`${lines.length} câu`, `${lines.length} lines`), tab: "scenes" },
        };
        updateActiveChat((c) => ({ ...c, messages: [...c.messages, reply] }));
        setArtifactTab("scenes");
        setArtifactOpen(true);
      } else if (intent === "voice") {
        await synthesizeVoice();
        const reply: ChatMessage = {
          id: `m_a_${Date.now()}`,
          role: "assistant",
          content: t(`Tôi đã tạo giọng đọc bằng **${voiceProvider}** (${voiceId}). Mở tab Giọng đọc để nghe thử hoặc đổi tốc độ đọc.`, `I created the voiceover with **${voiceProvider}** (${voiceId}). Open the Voice tab to listen or change the speed.`),
          timestamp: new Date().toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }),
          artifactCard: { title: t("Giọng đọc", "Voiceover"), subtitle: voiceId, tab: "voice" },
        };
        updateActiveChat((c) => ({ ...c, messages: [...c.messages, reply] }));
        setArtifactTab("voice");
        setArtifactOpen(true);
      } else {
        const res = await generateScript(text);
        const reply: ChatMessage = {
          id: `m_a_${Date.now()}`,
          role: "assistant",
          content: [
            res.full_script,
            res.provider === "offline-mock"
              ? t("— Đây là bản nháp giả vì máy chủ chưa có AI key (GEMINI_API_KEY, DEEPSEEK_API_KEY hoặc OPENAI_API_KEY). Không trừ credit.", "— This is a mock draft because the server has no AI key (GEMINI_API_KEY, DEEPSEEK_API_KEY or OPENAI_API_KEY). No credits were used.")
              : t(`— Dùng ${res.lines.length}/${res.sceneCount} cảnh · đã trừ ${res.credits_used} AI credits (${modelLabel(res.model)}).`, `— Used ${res.lines.length}/${res.sceneCount} scenes · ${res.credits_used} AI credits charged (${modelLabel(res.model)}).`),
            res.dialogueProblem && t(`— Chưa dùng được lời thoại của phim: ${res.dialogueProblem}`, `— The film's dialogue could not be used: ${res.dialogueProblem}`),
          ]
            .filter(Boolean)
            .join("\n\n"),
          timestamp: new Date().toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }),
          artifactCard: { title: t("Kịch bản phim", "Film script"), subtitle: t(`${res.lines.length} cảnh · ${modelLabel(res.model)}`, `${res.lines.length} scenes · ${modelLabel(res.model)}`), tab: "script" },
        };
        updateActiveChat((c) => ({ ...c, messages: [...c.messages, reply] }));
        setArtifactTab("script");
        setArtifactOpen(true);
      }
    } catch (err) {
      const errMsg: ChatMessage = {
        id: `m_e_${Date.now()}`,
        role: "assistant",
        content: errorText(err),
        timestamp: new Date().toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }),
      };
      updateActiveChat((c) => ({ ...c, messages: [...c.messages, errMsg] }));
    } finally {
      busyRef.current = false;
      setBusyChatId(null);
      setBusyStep("");
      if (shownChatId.current !== activeChat.id) updateActiveChat((c) => ({ ...c, unread: true }));
      void announceDone(prefs);
    }
  }

  function exportAllData() {
    const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), projects }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "erlangshen-data.json";
    a.click();
    URL.revokeObjectURL(url);
    setDialog(null);
    setNotice(t(`Đang lưu ${a.download} vào thư mục Downloads của bạn.`, `Saving ${a.download} to your Downloads folder.`));
  }

  const isEmptyChat = activeChat.messages.length === 0;
  const south = weatherCity !== null && WEATHER_CITIES[weatherCity].south;
  // A new line for each chat, not for each render
  const greeting = useMemo(
    () => pickGreeting({ now: new Date(), name: prefs.greetByName ? prefs.callName.trim() || userLabel?.split("@")[0] : undefined, weather, south, lang }),
    [activeChat.id, userLabel, prefs.greetByName, prefs.callName, weather, south, lang],
  );
  const scene = useMemo(() => sceneOn(new Date(), south), [activeChat.id, south]);

  const composer = (
    <Composer
      prompt={prompt}
      menuSide={isEmptyChat ? "bottom" : "top"}
      placeholder={isEmptyChat ? t("Mô tả thước phim hoặc đặt câu hỏi", "Describe a film or ask a question") : t("Nhắn tiếp cho Erlang Shen", "Reply to Erlang Shen")}
      sending={busyChatId !== null}
      projects={projects}
      activeProject={activeProject}
      chat={activeChat}
      models={models}
      model={model}
      effort={effort}
      engine={engine}
      onChangePrompt={setPrompt}
      onSend={handleSend}
      onSelectProject={(p) => { if (p.id !== activeProject.id) handleSelectChat(p.id, firstChat(p).id); }}
      onPickVideo={pickVideoFile}
      onOpenStudio={openStudio}
      onRefreshEngine={probeEngine}
      onChangeModel={changeModel}
      onChangeEffort={(next) => { localStorage.setItem(EFFORT_STORAGE_KEY, next); setEffort(next); }}
      onChangeChat={(patch) => updateActiveChat((c) => ({ ...c, ...patch }))}
    />
  );

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-canvas text-ink">
      <TitleBar
        chat={activeChat}
        projectId={activeProject.id}
        projects={projects}
        chatActions={chatActions}
        busyChatId={busyChatId}
        sidebarWidth={sidebarOpen ? railWidth : null}
        studioOpen={artifactOpen}
        canGoBack={historyTarget(-1) >= 0}
        canGoForward={historyTarget(1) >= 0}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        onSetStudioOpen={setArtifactOpen}
        onBack={() => navigateHistory(-1)}
        onForward={() => navigateHistory(1)}
        onNewChat={handleNewChat}
        onNewProject={handleNewProject}
        onImport={() => importRef.current?.click()}
        onExport={handleExportEsproj}
      />
      <input
        ref={importRef}
        type="file"
        accept=".esproj,.json"
        className="hidden"
        onChange={(e) => {
          e.target.files?.[0]?.text().then(handleImportEsproj).catch(() => {});
          e.target.value = "";
        }}
      />
      {dialog === "settings" && (
        <SettingsDialog
          page={settingsPage}
          onChangePage={setSettingsPage}
          api={api}
          apiBase={API_BASE}
          signedIn={accessToken !== null}
          prefs={prefs}
          onChangePrefs={changePrefs}
          refreshToken={() => localStorage.getItem(REFRESH_STORAGE_KEY) ?? ""}
          onRenamed={(name) => {
            localStorage.setItem(USER_STORAGE_KEY, name);
            setUserLabel(name);
          }}
          onLogin={() => {
            setDialog(null);
            startDesktopLogin();
          }}
          onSignOut={signOut}
          engine={engine}
          models={models}
          hwid={hwid}
          weatherCity={weatherCity}
          mark={mark}
          zoom={"__TAURI_INTERNALS__" in window ? { level: zoomLevel, set: setZoomLevel } : null}
          onChangeLang={changeLang}
          onChangeWeatherCity={changeWeatherCity}
          onChangeMark={changeMark}
          onRefreshEngine={probeEngine}
          onOpenWeb={openWeb}
          onExportData={exportAllData}
          onClose={() => setDialog(null)}
        />
      )}
      <Tooltips />
      {zoomPercent !== null && <ZoomToast percent={zoomPercent} onReset={resetZoom} />}
      {deleting && (
        <ConfirmDialog
          title={deleting.kind === "chat" ? t("Xoá phiên?", "Delete session?") : t("Xoá dự án?", "Delete project?")}
          message={
            deleting.kind === "chat"
              ? t("Phiên này sẽ bị xoá vĩnh viễn. Không thể hoàn tác.", "This session will be permanently deleted. This can’t be undone.")
              : t("Dự án này và mọi phiên trong đó sẽ bị xoá vĩnh viễn. Không thể hoàn tác.", "This project and all its sessions will be permanently deleted. This can’t be undone.")
          }
          onConfirm={() => (deleting.kind === "chat" ? applyChatChange(takeChat(projects, deleting.id)) : handleDeleteProject(deleting.id))}
          onClose={() => setDeleting(null)}
        />
      )}
      {dialog === "feedback" && <FeedbackDialog onSend={sendFeedback} onClose={() => setDialog(null)} />}

      <div className="flex min-h-0 flex-1">
        {sidebarOpen && (
          <Sidebar
            width={railWidth}
            onResize={setRailWidth}
            query={searchQuery}
            onChangeQuery={setSearchQuery}
            projects={projects}
            activeProjectId={activeProject.id}
            activeChatId={activeChat.id}
            chatActions={chatActions}
            busyChatId={busyChatId}
            engine={engine}
            userLabel={userLabel}
            userPlan={userPlan}
            userEmail={userEmail}
            quota={quota}
            authStatus={authStatus}
            onChangeLang={changeLang}
            onOpenSettings={openSettings}
            onOpenFeedback={() => setDialog("feedback")}
            onOpenWeb={openWeb}
            onSelectChat={handleSelectChat}
            onNewChat={handleNewChat}
            onNewProject={handleNewProject}
            onDeleteProject={(id) => setDeleting({ kind: "project", id })}
            onExport={handleExportEsproj}
            onImport={() => importRef.current?.click()}
            onDesktopLogin={startDesktopLogin}
            onSignOut={signOut}
            onRefreshEngine={probeEngine}
          />
        )}

        <main className="flex min-w-0 flex-1 flex-col">
          {offlineBanner && (
            <div role="alert" className="mx-6 mt-2 flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-[13px] text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span className="min-w-0 break-words">{offlineBanner}</span>
            </div>
          )}

          {nudge && (
            <div role="status" className="mx-6 mt-2 flex items-center gap-3 rounded-xl border border-line bg-hover px-4 py-2.5 text-[13px]">
              <span className="min-w-0 flex-1">
                {nudge === "break"
                  ? t("Bạn đã làm khá lâu rồi. Nghỉ vài phút nhé.", "You have been at it for a while. Take a short break.")
                  : t("Đang trong giờ yên tĩnh của bạn. Phim vẫn đợi được đến mai.", "These are your quiet hours. The film can wait until tomorrow.")}
              </span>
              <button type="button" onClick={() => setNudge(null)} className="shrink-0 rounded-lg px-2 py-1 hover:bg-active">{t("Bỏ qua", "Dismiss")}</button>
            </div>
          )}

          {notice && (
            <div role="status" className="mx-6 mt-2 rounded-xl border border-line bg-hover px-4 py-2.5 text-[13px] text-ink">
              {notice}
            </div>
          )}

          {isEmptyChat ? (
            <div className="@container relative flex min-h-0 flex-1 flex-col items-center justify-center-safe px-6 pb-10 [@media(max-height:420px)]:overflow-y-auto [@media(max-height:420px)]:pb-4">
              <SeasonScene key={prefs.motion} scene={scene} />
              <div className="relative w-full max-w-[720px]">
                {/* The greeting stays centred. The hound needs 78 px to its right, less what is free beyond the composer */}
                <div className="grid grid-cols-[minmax(var(--side),1fr)_auto_minmax(var(--side),1fr)] [--side:clamp(0px,438px-50cqw,78px)] [@media(max-height:260px)]:hidden">
                  <Greeting text={greeting} mark={mark} onChangeMark={() => openSettings("appearance")} />
                  <Hound key={prefs.motion} />
                </div>
                {composer}
              </div>
            </div>
          ) : (
            <>
              <div className="min-h-0 flex-1 overflow-y-auto px-6">
                <div className="mx-auto max-w-(--transcript) space-y-6 py-6">
                  {activeChat.messages.map((m) => (
                    <div key={m.id} id={m.id} className={`flex scroll-mt-4 ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[85%] text-[14.5px] leading-relaxed ${
                          m.role === "user" ? "rounded-2xl bg-hover px-4 py-2.5" : ""
                        }`}
                      >
                        <div className="break-words whitespace-pre-wrap">{m.content}</div>
                        {m.artifactCard && (
                          <button
                            type="button"
                            onClick={() => openStudio(m.artifactCard!.tab)}
                            className="mt-3 flex w-full items-center gap-3 rounded-xl border border-line px-3.5 py-3 text-left hover:bg-rail"
                          >
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-hover">
                              <Film className="h-4 w-4" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13.5px] font-medium">{m.artifactCard.title}</span>
                              <span className="block truncate text-[12px] text-faint">{m.artifactCard.subtitle}</span>
                            </span>
                            <span className="shrink-0 text-[12.5px] text-muted">{t("Mở Studio", "Open Studio")}</span>
                          </button>
                        )}
                        {m.role === "assistant" && <div className="mt-1.5 text-[12px] text-faint">{m.timestamp}</div>}
                      </div>
                    </div>
                  ))}
                  {busyChatId === activeChat.id && (
                    <div role="status" className="flex items-center gap-2.5 text-[13.5px] text-muted">
                      <ErlangMark className="h-5 animate-pulse" />
                      {busyStep || t("Đang xử lý...", "Working...")}
                    </div>
                  )}
                  <div ref={endRef} />
                </div>
              </div>
              <div className="shrink-0 px-6 pt-2 pb-3">
                <div className="mx-auto max-w-(--transcript)">{composer}</div>
              </div>
            </>
          )}
        </main>

        {artifactOpen && (
          <StudioArtifactPanel
            loadThumbnail={loadThumbnail}
            projectName={activeProject.name}
            videoPath={activeChat.videoPath}
            youtubeUrl={activeChat.youtubeUrl ?? ""}
            sceneThreshold={sceneThreshold}
            tab={artifactTab}
            scenes={activeChat.scenes}
            dialogue={activeChat.dialogue}
            busyStep={busyChatId === null ? null : busyStep || t("Đang xử lý...", "Working...")}
            entitlements={entitlements}
            scriptText={activeChat.scriptText}
            tone={activeChat.tone ?? "cinematic"}
            language={activeChat.language ?? "vi"}
            targetDurationSec={activeChat.targetDurationSec ?? 90}
            presets={presets}
            selectedPresetId={selectedPresetId}
            voices={voices}
            voiceId={voiceId}
            voiceProvider={voiceProvider}
            voiceSpeed={voiceSpeed}
            voiceStatus={voiceStatus}
            narrationMs={activeChat.narration?.durationMs ?? null}
            voiceAudioUrl={voiceAudioUrl}
            exportSettings={activeChat.exportSettings ?? DEFAULT_EXPORT}
            exportProgress={exportProgress}
            exportStatus={exportStatus}
            ffmpegReady={engine.ffmpegAvailable}
            recommendedEncoder={engine.recommendedEncoder}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            onChangeTab={setArtifactTab}
            onClose={() => setArtifactOpen(false)}
            onChangeVideoPath={setVideoPath}
            onPickVideoFile={pickVideoFile}
            onChangeYoutubeUrl={(val) => updateActiveChat((c) => ({ ...c, youtubeUrl: val }))}
            onIngestYoutube={() => runStep(t("Đang tải video từ YouTube...", "Downloading the video from YouTube..."), ingestYoutube)}
            onRecognizeDialogue={() => runStep(t("Đang nghe lời thoại...", "Listening to the dialogue..."), loadDialogue)}
            onImportSubtitles={() => runStep(t("Đang đọc phụ đề...", "Reading the subtitles..."), importSubtitles)}
            onPickOutputPath={() => { pickOutputPath().catch((err) => setOfflineBanner(errorText(err))); }}
            onChangeThreshold={setSceneThreshold}
            onToggleScene={(idx) => {
              pushUndoSnapshot();
              updateActiveChat((c) => ({
                ...c,
                scenes: c.scenes.map((s) => (s.index === idx ? { ...s, selected: !s.selected } : s)),
              }));
            }}
            onUpdateSceneSummary={(idx, summary) => {
              updateActiveChat((c) => ({
                ...c,
                scenes: c.scenes.map((s) => (s.index === idx ? { ...s, summary } : s)),
              }));
            }}
            onMoveScene={moveScene}
            onAddScene={() => {
              pushUndoSnapshot();
              const lastEnd = activeChat.scenes.length ? activeChat.scenes[activeChat.scenes.length - 1].end_ms : 0;
              const nextIdx = activeChat.scenes.reduce((m, s) => Math.max(m, s.index), 0) + 1;
              updateActiveChat((c) => ({
                ...c,
                scenes: [
                  ...c.scenes,
                  { index: nextIdx, start_ms: lastEnd, end_ms: lastEnd + 8000, summary: t("Cảnh mới", "New scene"), selected: true },
                ],
              }));
            }}
            onRemoveScene={(idx) => {
              pushUndoSnapshot();
              updateActiveChat((c) => ({ ...c, scenes: c.scenes.filter((s) => s.index !== idx) }));
            }}
            onDetectScenes={() => runStep(t("Đang tách cảnh...", "Detecting scenes..."), runSceneBreakdown)}
            onChangeScript={(val) => updateActiveChat((c) => ({ ...c, scriptText: val, narration: undefined }))}
            onChangeTone={(val) => updateActiveChat((c) => ({ ...c, tone: val }))}
            onChangeLanguage={(val) => updateActiveChat((c) => ({ ...c, language: val }))}
            onChangeTargetDuration={(val) => updateActiveChat((c) => ({ ...c, targetDurationSec: val }))}
            onChangePreset={(id) => {
              setSelectedPresetId(id);
              const p = presets.find((x) => x.id === id);
              if (p) {
                updateActiveChat((c) => ({ ...c, tone: p.tone }));
                setVoiceSpeed(p.default_tempo);
              }
            }}
            onGenerateScript={() => runStep(t("Đang viết kịch bản...", "Writing the script..."), async () => {
              const res = await generateScript();
              if (res.provider === "offline-mock") throw new Error(t("Máy chủ chưa có AI key nên đây chỉ là bản nháp giả, không trừ credit.", "The server has no AI key, so this is only a mock draft. No credits were used."));
              if (res.dialogueProblem) throw new Error(t(`Kịch bản chưa dùng được lời thoại của phim: ${res.dialogueProblem}`, `The script could not use the film's dialogue: ${res.dialogueProblem}`));
            })}
            onChangeVoiceId={(id, provider) => {
              setVoiceId(id);
              setVoiceProvider(provider);
            }}
            onChangeVoiceSpeed={setVoiceSpeed}
            onSynthesizeVoice={() => runStep(t("Đang tạo giọng đọc...", "Creating the voiceover..."), synthesizeVoice)}
            onChangeExportSettings={(patch) =>
              updateActiveChat((c) => ({
                ...c,
                exportSettings: { ...(c.exportSettings ?? DEFAULT_EXPORT), ...patch },
              }))
            }
            onExportVideo={() => { runStep(t("Đang xuất phim...", "Exporting the film..."), () => exportVideo().catch((err) => { setExportProgress(null); setExportStatus(errorText(err)); })); }}
            onUndo={handleUndo}
            onRedo={handleRedo}
          />
        )}
      </div>
    </div>
  );
}
