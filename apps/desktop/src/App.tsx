import { useEffect, useMemo, useRef, useState } from "react";
import { APP_VERSION, PLAN_ENTITLEMENTS, type PlanEntitlements, type PublicSystemInfo } from "@erlangshen/contracts";
import { Film, WifiOff } from "lucide-react";
import { Composer } from "./components/Composer";
import { ErlangMark } from "./components/ErlangMark";
import { Hound } from "./components/Hound";
import { SeasonScene } from "./components/SeasonScene";
import { Sidebar } from "./components/Sidebar";
import { StudioArtifactPanel } from "./components/StudioArtifactPanel";
import { TitleBar } from "./components/TitleBar";
import { pickGreeting } from "./greeting";
import { exportRefusal, isOlderVersion, readIntent, sceneDialogue, withUniqueIds } from "./studio";
import { sceneOn } from "./scene";
import type {
  ArtifactTab,
  ChatMessage,
  DialogueLine,
  EngineCapabilities,
  ExportSettings,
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
      .then((res) => readJson<{ data_url: string }>(res, "Không có ảnh xem trước"))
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
const WEATHER_CITY_STORAGE_KEY = "erlangshen_desktop_weather_city";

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
    name: "Dự án đầu tiên",
    serverLabel: "Local Workstation",
    online: true,
    chats: [
      {
        id: "chat_01",
        title: "Phiên dựng phim mới",
        updatedAt: "Vừa xong",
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

function loadInitialProjects(): StudioProject[] {
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (!raw) return INITIAL_PROJECTS;
    const parsed = JSON.parse(raw) as StudioProject[];
    return Array.isArray(parsed) && parsed.length > 0 ? withUniqueIds(parsed) : INITIAL_PROJECTS;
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

/** fetch() reports an unreachable server as a bare TypeError. */
function errorText(err: unknown): string {
  if (err instanceof TypeError) return "Không kết nối được tới máy chủ hoặc Local Engine.";
  return err instanceof Error ? err.message : "Đã xảy ra lỗi.";
}

export function App() {
  const [projects, setProjects] = useState<StudioProject[]>(loadInitialProjects);
  const [activeProjectId, setActiveProjectId] = useState(() => loadInitialProjects()[0].id);
  const [activeChatId, setActiveChatId] = useState<string | null>(() => loadInitialProjects()[0].chats[0]?.id ?? null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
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
  const [userPlan, setUserPlan] = useState<string | null>(null);
  const [entitlements, setEntitlements] = useState<PlanEntitlements>(PLAN_ENTITLEMENTS.free);
  const [quotaLabel, setQuotaLabel] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<string | null>(null);
  const [offlineBanner, setOfflineBanner] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  const [voices, setVoices] = useState<VoiceOption[]>(DEFAULT_VOICES);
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
  const activeChat = activeProject.chats.find((c) => c.id === activeChatId) ?? activeProject.chats[0];

  // Weather only flavours the greeting, and is looked up only once the user has picked a city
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
    for (const key of [TOKEN_STORAGE_KEY, REFRESH_STORAGE_KEY, USER_STORAGE_KEY]) localStorage.removeItem(key);
    setAccessToken(null);
    setUserLabel(null);
    setUserPlan(null);
    setEntitlements(PLAN_ENTITLEMENTS.free);
    setQuotaLabel(null);
    setAuthStatus(null);
  }

  /** Calls the API as the signed-in user, renewing the one-hour access token when it has expired. */
  async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
    const send = () =>
      fetch(`${API_BASE}${path}`, {
        ...init,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem(TOKEN_STORAGE_KEY)}` },
      });
    if (!localStorage.getItem(TOKEN_STORAGE_KEY)) throw new Error("Hãy đăng nhập để dùng tính năng này.");
    const res = await send();
    if (res.status !== 401) return res;
    const renewed = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: localStorage.getItem(REFRESH_STORAGE_KEY) ?? "" }),
    });
    if (renewed.status === 400 || renewed.status === 401) {
      signOut();
      throw new Error("Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.");
    }
    const { access_token } = await readJson<{ access_token: string }>(renewed, "Không thể gia hạn phiên đăng nhập");
    localStorage.setItem(TOKEN_STORAGE_KEY, access_token);
    setAccessToken(access_token);
    return send();
  }

  /** Asks the server each time, so a changed plan counts at once and an unreachable server means no. */
  async function currentPlan(): Promise<PlanEntitlements> {
    const data = await readJson<{
      plan: string;
      entitlements: PlanEntitlements;
      quota: { remaining: number; limit: number };
    }>(await apiFetch("/auth/entitlements"), "Không thể kiểm tra gói dịch vụ");
    setUserPlan(data.plan);
    setEntitlements(data.entitlements);
    setQuotaLabel(`${data.quota.remaining.toLocaleString("vi-VN")} / ${data.quota.limit.toLocaleString("vi-VN")} credits`);
    return data.entitlements;
  }

  async function fetchEntitlements() {
    await currentPlan().catch(() => {}); // only refreshes what is shown
  }

  async function checkSystem() {
    const res = await fetch(`${API_BASE}/public/system`);
    if (!res.ok) return;
    const system = (await res.json()) as PublicSystemInfo;
    if (system.maintenance_mode) setOfflineBanner("Máy chủ đang bảo trì. Các tính năng cần đăng nhập tạm thời không dùng được.");
    else if (isOlderVersion(APP_VERSION, system.min_desktop_version)) {
      setOfflineBanner(`Phiên bản ${APP_VERSION} đã cũ. Hãy cập nhật lên bản ${system.min_desktop_version} trở lên.`);
    } else if (system.announcement.enabled && system.announcement.text_vi) setOfflineBanner(system.announcement.text_vi);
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
      fetchEntitlements();
    }
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeChat?.messages.length]);

  // Keyboard shortcuts for Undo / Redo
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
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
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              chats: p.chats.map((c) => (c.id === activeChat.id ? updater(c) : c)),
            }
          : p,
      ),
    );
  }

  function handleSelectChat(projectId: string, chatId: string) {
    const targetProject = projects.find((p) => p.id === projectId);
    setActiveProjectId(projectId);
    setActiveChatId(chatId);
    setUndoStack([]);
    setRedoStack([]);
    if (targetProject && !targetProject.online) {
      setOfflineBanner(
        `Máy chủ "${targetProject.serverLabel}" của dự án "${targetProject.name}" đang Offline. Bạn vẫn có thể xem lại lịch sử nhưng không thể chạy Local Engine trên dự án này.`,
      );
    } else {
      setOfflineBanner(null);
    }
  }

  function handleNewChat() {
    const newId = `chat_${Date.now()}`;
    const newChat: ProjectChat = {
      id: newId,
      title: "Phiên dựng phim mới",
      updatedAt: "Vừa xong",
      videoPath: activeChat.videoPath,
      youtubeUrl: "",
      messages: [],
      scenes: activeChat.scenes,
      dialogue: activeChat.dialogue,
      scriptText: "",
      tone: "cinematic",
      language: "vi",
      targetDurationSec: 90,
      exportSettings: { ...DEFAULT_EXPORT, outputPath: `${activeProject.id}_${Date.now()}.mp4` },
    };
    setProjects((prev) =>
      prev.map((p) => (p.id === activeProject.id ? { ...p, chats: [newChat, ...p.chats] } : p)),
    );
    setActiveChatId(newId);
    setOfflineBanner(null);
  }

  function projectLimitReached(): boolean {
    if (projects.length < entitlements.maxProjects) return false;
    setOfflineBanner(`Gói hiện tại cho tối đa ${entitlements.maxProjects} dự án. Hãy xoá bớt dự án hoặc nâng cấp gói.`);
    return true;
  }

  function handleNewProject() {
    if (projectLimitReached()) return;
    const pid = `prj_${Date.now().toString(36)}`;
    const cid = `chat_${Date.now().toString(36)}`;
    const created: StudioProject = {
      id: pid,
      name: `Studio Project ${projects.length + 1}`,
      serverLabel: "Local Workstation",
      online: true,
      chats: [
        {
          id: cid,
          title: "Phiên khởi tạo mới",
          updatedAt: "Vừa xong",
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
    const name = projects.find((p) => p.id === projectId)?.name ?? "";
    if (!window.confirm(`Xoá dự án "${name}"? Không thể hoàn tác.`)) return;
    const remaining = projects.filter((p) => p.id !== projectId);
    setProjects(remaining);
    if (activeProjectId === projectId) {
      setActiveProjectId(remaining[0].id);
      setActiveChatId(remaining[0].chats[0]?.id ?? null);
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
    setNotice(`Đang lưu ${a.download} vào thư mục Downloads của bạn.`);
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
        name: m.title || "Imported .esproj",
        serverLabel: "Local Workstation",
        online: true,
        chats: [
          {
            id: cid,
            title: "Imported timeline",
            updatedAt: "Vừa nhập",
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
      setOfflineBanner("File dự án không hợp lệ.");
    }
  }

  function changeWeatherCity(city: WeatherCity | null) {
    if (city) localStorage.setItem(WEATHER_CITY_STORAGE_KEY, city);
    else localStorage.removeItem(WEATHER_CITY_STORAGE_KEY);
    setWeather(undefined);
    setWeatherCity(city);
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
    }
  }

  async function pickVideoFile() {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const picked = await invoke<string | null>("pick_video_file");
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
    if (!url) throw new Error("Hãy dán link YouTube trước.");
    if (!(await currentPlan()).youtubeIngest) throw new Error("Gói Free chưa gồm tải từ YouTube. Hãy nâng cấp lên gói Plus trở lên.");
    const data = await readJson<{
      title?: string;
      duration_ms?: number;
      local_path: string;
      chapters: Array<{ start_time: number; end_time: number; title: string }>;
    }>(await engineFetch("/projects/ingest/youtube", { url, download: true }), "Không thể tải video YouTube");
    setUndoStack([]);
    setRedoStack([]);
    updateActiveChat((c) => ({
      ...c,
      title: data.title ? data.title.slice(0, 38) : c.title,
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
    if (code === "HWID_BANNED") return "Máy này đã bị khoá. Hãy liên hệ hỗ trợ.";
    if (code === "WORKSTATION_LIMIT_REACHED") return "Gói của bạn đã dùng hết số máy. Hãy gỡ một máy trong Portal hoặc nâng cấp gói.";
    return `Không thể đăng ký máy này (HTTP ${res.status})`;
  }

  async function startDesktopLogin() {
    setAuthStatus("Đang mở trình duyệt...");
    try {
      const res = await fetch(`${API_BASE}/auth/desktop/flow`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ device_name: "Erlang Shen Desktop", platform: "windows", hwid }),
      });
      const data = await readJson<{ flow_id: string; poll_token: string }>(res, "Không thể bắt đầu đăng nhập");
      await openExternal(`${WEB_BASE}/?desktop_flow=${encodeURIComponent(data.flow_id)}`);
      setAuthStatus("Chờ xác nhận trình duyệt...");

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
          // The free plan has no workstation licence, but its AI features still work
          setAuthStatus(plan.maxWorkstations === 0 ? "Đã đăng nhập · gói Free" : (refusal ?? "Licensed · Active"));
          return;
        }
        if (st.status === "denied" || st.status === "expired") {
          setAuthStatus(st.status === "denied" ? "Bạn đã từ chối đăng nhập trên web." : "Yêu cầu đăng nhập đã hết hạn.");
          return;
        }
      }
      setAuthStatus("Yêu cầu đăng nhập đã hết hạn.");
    } catch (err) {
      setAuthStatus(errorText(err));
    }
  }

  async function runSceneBreakdown(): Promise<SceneItem[]> {
    if (!activeChat.videoPath) throw new Error("Hãy chọn video nguồn trong Studio trước.");
    const data = await readJson<{ scenes: Array<Omit<SceneItem, "selected">>; duration_ms: number }>(
      await engineFetch(`/projects/${activeProject.id}/scenes`, {
        video_path: activeChat.videoPath,
        threshold: sceneThreshold,
      }),
      "Không thể tách cảnh",
    );
    const scenes = data.scenes.map((s) => ({ ...s, selected: true }));
    pushUndoSnapshot();
    updateActiveChat((c) => ({ ...c, scenes, durationMs: data.duration_ms }));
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
    throw new Error("Mất kết nối với Local Engine khi đang xử lý.");
  }

  /** Reads a subtitle file, or listens to the film on this computer when none is given. */
  async function loadDialogue(subtitlePath?: string): Promise<DialogueLine[]> {
    const videoPath = activeChat.videoPath;
    if (!videoPath) throw new Error("Hãy chọn video nguồn trước.");
    const reply = await readJson<{ segments?: DialogueLine[]; job_id?: string }>(
      await engineFetch(`/projects/${activeProject.id}/transcribe`, {
        video_path: videoPath,
        srt_path: subtitlePath,
        async_job: !subtitlePath,
      }),
      "Không thể đọc lời thoại",
    );
    let lines = reply.segments;
    if (reply.job_id) {
      type Job = { status: string; progress_pct: number; error?: string; result?: { segments: DialogueLine[] } };
      const job = await waitForJob<Job>(reply.job_id, (j) => setBusyStep(`Đang nghe lời thoại... ${j.progress_pct}%`));
      if (!job.result) throw new Error(job.error ?? "Không thể nhận dạng lời thoại");
      lines = job.result.segments;
    }
    const dialogue = lines ?? [];
    updateActiveChat((c) => (c.videoPath === videoPath ? { ...c, dialogue } : c));
    return dialogue;
  }

  async function importSubtitles() {
    const { invoke } = await import("@tauri-apps/api/core");
    const picked = await invoke<string | null>("pick_subtitle_file");
    if (picked) await loadDialogue(picked);
  }

  /** Writes the script, first finding the scenes and the dialogue it is based on if that has not been done. */
  async function generateScript(customPrompt = "") {
    await currentPlan(); // listening to a long film takes minutes, so find out first whether the user is signed in
    setBusyStep("Đang tách cảnh...");
    const allScenes = activeChat.scenes.length ? activeChat.scenes : await runSceneBreakdown();
    const scenes = allScenes.filter((s) => s.selected);
    if (!scenes.length) throw new Error("Hãy chọn ít nhất một cảnh.");
    let dialogue = activeChat.dialogue;
    let dialogueProblem: string | null = null;
    if (!dialogue && activeChat.videoPath) {
      setBusyStep("Đang nghe lời thoại...");
      // A film without sound or recognizer can still get a script from the scene notes and the request
      dialogue = await loadDialogue().catch((err) => {
        dialogueProblem = errorText(err);
        return undefined;
      });
    }
    setBusyStep("Đang viết kịch bản...");
    const res = await apiFetch("/ai/script/generate", {
      method: "POST",
      body: JSON.stringify({
        project_title: activeProject.name,
        language: activeChat.language ?? "vi",
        tone: activeChat.tone ?? "cinematic",
        target_duration_sec: activeChat.targetDurationSec ?? 90,
        preset_id: selectedPresetId || undefined,
        scenes: scenes.map((s) => ({
          index: s.index,
          start_ms: s.start_ms,
          end_ms: s.end_ms,
          summary: s.summary.slice(0, 1000),
          transcript: sceneDialogue(s, dialogue),
        })),
        custom_prompt: customPrompt.slice(0, 4000),
      }),
    });
    const data = await readJson<{
      full_script: string;
      lines: Array<{ scene_index: number }>;
      credits_used: number;
      provider: string;
    }>(res, "Không thể viết kịch bản");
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
    if (!activeChat.scriptText.trim()) throw new Error("Hãy viết kịch bản trước khi tạo giọng đọc.");
    setVoiceStatus("Đang tạo giọng đọc...");
    setVoiceAudioUrl(null);
    try {
      const { audio_data_url } = await readJson<{ audio_data_url: string }>(
        await apiFetch("/ai/voice/synthesize", {
          method: "POST",
          body: JSON.stringify({
            text: activeChat.scriptText,
            provider: voiceProvider,
            voice_id: voiceId,
            speed: voiceSpeed,
          }),
        }),
        "Không thể tạo giọng đọc",
      );
      setVoiceAudioUrl(audio_data_url);
      fetchEntitlements();
      // The export runs in the local engine, which needs the voiceover as a file
      const saved = await readJson<{ audio_path: string; duration_ms: number }>(
        await engineFetch(`/projects/${activeProject.id}/narration`, { audio_data_url }),
        "Không thể lưu giọng đọc",
      );
      updateActiveChat((c) => ({ ...c, narration: { path: saved.audio_path, durationMs: saved.duration_ms } }));
      setVoiceStatus(`Sẵn sàng (${(saved.duration_ms / 1000).toFixed(1)}s) · sẽ được ghép khi xuất video`);
    } catch (err) {
      setVoiceStatus(errorText(err));
      throw err;
    }
  }

  async function exportVideo() {
    const clips = activeChat.scenes
      .filter((s) => s.selected)
      .map((s) => ({ start_ms: s.start_ms, end_ms: s.end_ms }));
    if (!engine.online || !activeChat.videoPath || clips.length === 0) {
      setExportProgress(null);
      setExportStatus(
        !engine.online ? "Local Engine đang Offline." : !activeChat.videoPath ? "Chưa chọn video nguồn." : "Chưa chọn cảnh nào.",
      );
      return;
    }
    const cfg = activeChat.exportSettings ?? DEFAULT_EXPORT;
    setExportProgress(null);
    setExportStatus("Đang kiểm tra gói dịch vụ...");
    const plan = await currentPlan();
    const refusal = exportRefusal(plan, cfg.resolution) ?? (await registerDevice());
    if (refusal) throw new Error(refusal);
    setExportProgress(0);
    setExportStatus("Đang khởi tạo FFmpeg render job...");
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
      setExportStatus(typeof data.detail === "string" ? data.detail : "Export thất bại: kiểm tra lại đường dẫn và cảnh đã chọn");
      return;
    }
    type Job = { status: string; progress_pct: number; output_path?: string; encoder?: string; error?: string };
    const job = await waitForJob<Job>(data.job_id, (j) => {
      setExportProgress(j.progress_pct);
      setExportStatus(`Đang render (${j.encoder})... ${j.progress_pct}%`);
    });
    if (job.status === "failed") throw new Error(`Lỗi FFmpeg: ${job.error ?? "không rõ"}`);
    setExportProgress(100);
    setExportStatus(`Hoàn tất (${job.encoder}): ${job.output_path}`);
  }

  async function pickOutputPath() {
    const { invoke } = await import("@tauri-apps/api/core");
    const current = (activeChat.exportSettings ?? DEFAULT_EXPORT).outputPath.split(/[\\/]/).pop();
    const picked = await invoke<string | null>("pick_save_path", { defaultName: current || "erlang_shen_final.mp4" });
    if (picked) updateActiveChat((c) => ({ ...c, exportSettings: { ...(c.exportSettings ?? DEFAULT_EXPORT), outputPath: picked } }));
  }

  function moveScene(index: number, dir: -1 | 1) {
    if (!entitlements.timelineEdit) {
      setOfflineBanner("Sắp xếp lại cảnh cần gói Pro trở lên.");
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
      timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
    };
    updateActiveChat((c) => ({
      ...c,
      title: c.messages.length === 0 ? text.slice(0, 34) : c.title,
      messages: [...c.messages, userMsg],
    }));

    try {
      const intent = readIntent(text);
      if (intent === "scenes") {
        const scenes = await runSceneBreakdown();
        const reply: ChatMessage = {
          id: `m_a_${Date.now()}`,
          role: "assistant",
          content: `Tôi đã tách **${activeProject.name}** thành ${scenes.length} cảnh. Mở Studio để chọn, sắp xếp hoặc chỉnh sửa từng cảnh.`,
          timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
          artifactCard: { title: "Tách cảnh", subtitle: `${scenes.length} cảnh`, tab: "scenes" },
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
            ? `Tôi đã nghe phim và ghi lại ${lines.length} câu thoại. Lời thoại hiện dưới từng cảnh và sẽ được dùng khi viết kịch bản.`
            : "Tôi không nghe thấy lời thoại nào trong phim. Hãy ghi chú nội dung từng cảnh để kịch bản bám sát phim.",
          timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
          artifactCard: { title: "Lời thoại", subtitle: `${lines.length} câu`, tab: "scenes" },
        };
        updateActiveChat((c) => ({ ...c, messages: [...c.messages, reply] }));
        setArtifactTab("scenes");
        setArtifactOpen(true);
      } else if (intent === "voice") {
        await synthesizeVoice();
        const reply: ChatMessage = {
          id: `m_a_${Date.now()}`,
          role: "assistant",
          content: `Tôi đã tạo giọng đọc bằng **${voiceProvider}** (${voiceId}). Mở tab Giọng đọc để nghe thử hoặc đổi tốc độ đọc.`,
          timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
          artifactCard: { title: "Giọng đọc", subtitle: voiceId, tab: "voice" },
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
              ? "— Đây là bản nháp giả vì máy chủ chưa có AI key (GEMINI_API_KEY hoặc OPENAI_API_KEY). Không trừ credit."
              : `— Dùng ${res.lines.length}/${res.sceneCount} cảnh · đã trừ ${res.credits_used} AI credits (${res.provider}).`,
            res.dialogueProblem && `— Chưa dùng được lời thoại của phim: ${res.dialogueProblem}`,
          ]
            .filter(Boolean)
            .join("\n\n"),
          timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
          artifactCard: { title: "Kịch bản phim", subtitle: `${res.lines.length} cảnh · ${res.provider}`, tab: "script" },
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
        timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
      };
      updateActiveChat((c) => ({ ...c, messages: [...c.messages, errMsg] }));
    } finally {
      busyRef.current = false;
      setBusyChatId(null);
      setBusyStep("");
    }
  }

  const isEmptyChat = activeChat.messages.length === 0;
  const south = weatherCity !== null && WEATHER_CITIES[weatherCity].south;
  // A new line for each chat, not for each render
  const greeting = useMemo(
    () => pickGreeting({ now: new Date(), name: userLabel?.split("@")[0], weather, south }),
    [activeChat.id, userLabel, weather, south],
  );
  const scene = useMemo(() => sceneOn(new Date(), south), [activeChat.id, south]);

  const composer = (
    <Composer
      prompt={prompt}
      menuSide={isEmptyChat ? "bottom" : "top"}
      placeholder={isEmptyChat ? "Mô tả thước phim hoặc đặt câu hỏi" : "Nhắn tiếp cho Erlang Shen"}
      sending={busyChatId !== null}
      projects={projects}
      activeProject={activeProject}
      chat={activeChat}
      engine={engine}
      onChangePrompt={setPrompt}
      onSend={handleSend}
      onSelectProject={(p) => { if (p.id !== activeProject.id) handleSelectChat(p.id, p.chats[0].id); }}
      onPickVideo={pickVideoFile}
      onOpenStudio={openStudio}
      onRefreshEngine={probeEngine}
      onChangeChat={(patch) => updateActiveChat((c) => ({ ...c, ...patch }))}
    />
  );

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-canvas text-ink">
      <TitleBar
        title={activeChat.title}
        sidebarOpen={sidebarOpen}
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

      <div className="flex min-h-0 flex-1">
        {sidebarOpen && (
          <Sidebar
            projects={projects}
            activeProjectId={activeProject.id}
            activeChatId={activeChat.id}
            busyChatId={busyChatId}
            engine={engine}
            userLabel={userLabel}
            userPlan={userPlan}
            quotaLabel={quotaLabel}
            authStatus={authStatus}
            hwid={hwid}
            weatherCity={weatherCity}
            onChangeWeatherCity={changeWeatherCity}
            apiBase={API_BASE}
            onSelectChat={handleSelectChat}
            onNewChat={handleNewChat}
            onNewProject={handleNewProject}
            onDeleteProject={handleDeleteProject}
            onExport={handleExportEsproj}
            onImport={() => importRef.current?.click()}
            onDesktopLogin={startDesktopLogin}
            onSignOut={signOut}
            onRefreshEngine={probeEngine}
          />
        )}

        <main className="flex min-w-0 flex-1 flex-col">
          {offlineBanner && (
            <div role="alert" className="mx-6 mt-2 flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-[13px] text-amber-900">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span className="min-w-0 break-words">{offlineBanner}</span>
            </div>
          )}

          {notice && (
            <div role="status" className="mx-6 mt-2 rounded-xl border border-line bg-hover px-4 py-2.5 text-[13px] text-ink">
              {notice}
            </div>
          )}

          {isEmptyChat ? (
            <div className="@container relative flex min-h-0 flex-1 flex-col items-center justify-center px-6 pb-10">
              <SeasonScene scene={scene} />
              <div className="relative w-full max-w-[680px]">
                {/* The greeting stays centred; the hound has the free space to its right */}
                <div className="grid grid-cols-[minmax(92px,1fr)_auto_minmax(92px,1fr)]">
                  <h1 className="col-start-2 max-w-[430px] pb-6 text-center font-serif text-[34px] leading-tight tracking-[-0.02em] text-balance">
                    {greeting}
                  </h1>
                  <Hound />
                </div>
                {composer}
              </div>
            </div>
          ) : (
            <>
              <div className="min-h-0 flex-1 overflow-y-auto px-6">
                <div className="mx-auto max-w-[720px] space-y-6 py-6">
                  {activeChat.messages.map((m) => (
                    <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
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
                            <span className="shrink-0 text-[12.5px] text-muted">Mở Studio</span>
                          </button>
                        )}
                        {m.role === "assistant" && <div className="mt-1.5 text-[12px] text-faint">{m.timestamp}</div>}
                      </div>
                    </div>
                  ))}
                  {busyChatId === activeChat.id && (
                    <div role="status" className="flex items-center gap-2.5 text-[13.5px] text-muted">
                      <ErlangMark className="h-5 animate-pulse" />
                      {busyStep || "Đang xử lý..."}
                    </div>
                  )}
                  <div ref={endRef} />
                </div>
              </div>
              <div className="shrink-0 px-6 pt-2 pb-3">
                <div className="mx-auto max-w-[720px]">{composer}</div>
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
            busyStep={busyChatId === null ? null : busyStep || "Đang xử lý..."}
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
            onIngestYoutube={() => runStep("Đang tải video từ YouTube...", ingestYoutube)}
            onRecognizeDialogue={() => runStep("Đang nghe lời thoại...", loadDialogue)}
            onImportSubtitles={() => runStep("Đang đọc phụ đề...", importSubtitles)}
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
                  { index: nextIdx, start_ms: lastEnd, end_ms: lastEnd + 8000, summary: "New custom scene", selected: true },
                ],
              }));
            }}
            onRemoveScene={(idx) => {
              pushUndoSnapshot();
              updateActiveChat((c) => ({ ...c, scenes: c.scenes.filter((s) => s.index !== idx) }));
            }}
            onDetectScenes={() => runStep("Đang tách cảnh...", runSceneBreakdown)}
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
            onGenerateScript={() => runStep("Đang viết kịch bản...", async () => {
              const res = await generateScript();
              if (res.provider === "offline-mock") throw new Error("Máy chủ chưa có AI key nên đây chỉ là bản nháp giả, không trừ credit.");
              if (res.dialogueProblem) throw new Error(`Kịch bản chưa dùng được lời thoại của phim: ${res.dialogueProblem}`);
            })}
            onChangeVoiceId={(id, provider) => {
              setVoiceId(id);
              setVoiceProvider(provider);
            }}
            onChangeVoiceSpeed={setVoiceSpeed}
            onSynthesizeVoice={() => runStep("Đang tạo giọng đọc...", synthesizeVoice)}
            onChangeExportSettings={(patch) =>
              updateActiveChat((c) => ({
                ...c,
                exportSettings: { ...(c.exportSettings ?? DEFAULT_EXPORT), ...patch },
              }))
            }
            onExportVideo={() => { runStep("Đang xuất phim...", () => exportVideo().catch((err) => { setExportProgress(null); setExportStatus(errorText(err)); })); }}
            onUndo={handleUndo}
            onRedo={handleRedo}
          />
        )}
      </div>
    </div>
  );
}
