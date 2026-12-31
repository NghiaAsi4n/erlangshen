import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Film,
  Layers,
  Mic,
  PanelLeftOpen,
  PanelRightOpen,
  Paperclip,
  Scissors,
  Sparkles,
  WifiOff,
} from "lucide-react";
import { Sidebar } from "./components/Sidebar";
import { StudioArtifactPanel } from "./components/StudioArtifactPanel";
import type {
  ArtifactTab,
  ChatMessage,
  EngineCapabilities,
  ExportSettings,
  PresetOption,
  ProjectChat,
  SceneItem,
  StudioProject,
  VoiceOption,
} from "./types";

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

const DEFAULT_VOICES: VoiceOption[] = [
  { id: "hn_male_phuthang_news_48k-fhg", name: "Vbee — Phú Thăng (Hà Nội · Nam)", lang: "vi", provider: "vbee" },
  { id: "sg_female_thaotrinh_dialog_48k-fhg", name: "Vbee — Thảo Trinh (Sài Gòn · Nữ)", lang: "vi", provider: "vbee" },
  { id: "hn_female_maiphuong_vdts_48k-fhg", name: "Vbee — Mai Phương (Kể chuyện)", lang: "vi", provider: "vbee" },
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
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_PROJECTS;
  } catch {
    return INITIAL_PROJECTS;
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
  const [sending, setSending] = useState(false);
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
  const [quotaLabel, setQuotaLabel] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<string | null>(null);
  const [offlineBanner, setOfflineBanner] = useState<string | null>(null);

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

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const activeChat = activeProject.chats.find((c) => c.id === activeChatId) ?? activeProject.chats[0];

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
    setQuotaLabel(null);
  }

  /** Calls the API as the signed-in user, renewing the one-hour access token when it has expired. */
  async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
    const send = () =>
      fetch(`${API_BASE}${path}`, {
        ...init,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem(TOKEN_STORAGE_KEY)}` },
      });
    if (!localStorage.getItem(TOKEN_STORAGE_KEY)) throw new Error("Hãy đăng nhập để dùng tính năng AI.");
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

  async function fetchEntitlements() {
    try {
      const res = await apiFetch("/auth/entitlements");
      if (!res.ok) return;
      const data = (await res.json()) as {
        plan: string;
        quota: { remaining: number; limit: number };
      };
      setUserPlan(data.plan);
      setQuotaLabel(`${data.quota.remaining.toLocaleString("vi-VN")} / ${data.quota.limit.toLocaleString("vi-VN")} credits`);
    } catch {
      // ignore offline
    }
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  function handleNewProject() {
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
  }

  function handleImportEsproj(jsonText: string) {
    try {
      const m = JSON.parse(jsonText) as {
        id?: string;
        title?: string;
        video_path?: string;
        youtube_url?: string;
        scenes?: SceneItem[];
        script_text?: string;
      };
      const pid = m.id || `prj_imp_${Date.now().toString(36)}`;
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
      // ignore invalid JSON
    }
  }

  async function pickVideoFile() {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const picked = await invoke<string | null>("pick_video_file");
      if (picked) {
        updateActiveChat((c) => ({ ...c, videoPath: picked }));
      }
    } catch {
      // Browser preview fallback: focus input
    }
  }

  /** Downloads the film, because scenes and exports are made from a local file. */
  async function ingestYoutube() {
    const url = (activeChat.youtubeUrl ?? "").trim();
    if (!url) return;
    try {
      const data = await readJson<{
        title?: string;
        duration_ms?: number;
        local_path: string;
        chapters: Array<{ start_time: number; end_time: number; title: string }>;
      }>(await engineFetch("/projects/ingest/youtube", { url, download: true }), "Không thể tải video YouTube");
      pushUndoSnapshot();
      updateActiveChat((c) => ({
        ...c,
        title: data.title ? data.title.slice(0, 38) : c.title,
        durationMs: data.duration_ms,
        videoPath: data.local_path,
        scenes: data.chapters.map((ch, idx) => ({
          index: idx + 1,
          start_ms: Math.round(ch.start_time * 1000),
          end_ms: Math.round(ch.end_time * 1000),
          summary: ch.title,
          selected: true,
        })),
      }));
      setOfflineBanner(null);
    } catch (err) {
      setOfflineBanner(errorText(err));
    }
  }

  async function startDesktopLogin() {
    setAuthStatus("Đang mở trình duyệt...");
    try {
      const res = await fetch(`${API_BASE}/auth/desktop/flow`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ device_name: "Erlang Shen Desktop", platform: "windows", hwid }),
      });
      if (!res.ok) throw new Error("API Gateway offline");
      const data = (await res.json()) as { flow_id: string; poll_token: string };
      const url = `${WEB_BASE}/?desktop_flow=${encodeURIComponent(data.flow_id)}`;
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("open_external_url", { url });
      } catch {
        window.open(url, "_blank");
      }
      setAuthStatus("Chờ xác nhận trình duyệt...");

      for (let i = 0; i < 40; i++) {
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
          const device = await apiFetch("/auth/devices/register", {
            method: "POST",
            body: JSON.stringify({
              hwid,
              device_name: "Erlang Shen Desktop",
              platform: "windows",
              arch: "x64",
              app_version: "v0.1.0",
            }),
          });
          const label = st.user?.display_name || st.user?.email || "Authenticated";
          localStorage.setItem(USER_STORAGE_KEY, label);
          setUserLabel(label);
          // The free plan has no workstation licence, but its AI features still work
          setAuthStatus(device.ok ? "Licensed · Active" : "Đã đăng nhập · thiết bị chưa có bản quyền");
          await fetchEntitlements();
          return;
        }
        if (st.status === "denied" || st.status === "expired") {
          setAuthStatus(`Phiên: ${st.status}`);
          return;
        }
      }
    } catch (err) {
      setAuthStatus(err instanceof Error ? err.message : "Lỗi kết nối");
    }
  }

  async function runSceneBreakdown(): Promise<SceneItem[]> {
    if (!activeChat.videoPath) throw new Error("Hãy chọn video nguồn trong Studio Panel trước.");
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

  async function generateScript(customPrompt = "") {
    const res = await apiFetch("/ai/script/generate", {
      method: "POST",
      body: JSON.stringify({
        project_title: activeProject.name,
        language: activeChat.language ?? "vi",
        tone: activeChat.tone ?? "cinematic",
        target_duration_sec: activeChat.targetDurationSec ?? 90,
        preset_id: selectedPresetId || undefined,
        scenes: activeChat.scenes.filter((s) => s.selected),
        custom_prompt: customPrompt,
      }),
    });
    const data = await readJson<{ full_script: string; lines: unknown[]; credits_used: number; provider: string }>(
      res,
      "Không thể viết kịch bản",
    );
    pushUndoSnapshot();
    // A voiceover of the previous script must not end up in the export
    updateActiveChat((c) => ({ ...c, scriptText: data.full_script, narration: undefined }));
    fetchEntitlements();
    return data;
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
      setExportStatus(
        !engine.online ? "Local Engine đang Offline." : !activeChat.videoPath ? "Chưa chọn video nguồn." : "Chưa chọn cảnh nào.",
      );
      return;
    }
    const cfg = activeChat.exportSettings ?? DEFAULT_EXPORT;
    setExportProgress(0);
    setExportStatus("Đang khởi tạo FFmpeg render job...");
    const res = await engineFetch(`/projects/${activeProject.id}/export`, {
      source_path: activeChat.videoPath,
      output_path: cfg.outputPath || `${activeProject.id}_final.mp4`,
      resolution: cfg.resolution,
      audio_path: activeChat.narration?.path,
      audio_ducking: cfg.audioDucking,
      narration_volume: cfg.narrationVolume,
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
    await followExportJob(data.job_id);
  }

  /** Polls instead of using EventSource, which cannot send the engine token header. */
  async function followExportJob(jobId: string) {
    let failures = 0;
    while (failures < 5) {
      try {
        const res = await engineFetch(`/jobs/${jobId}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const job = (await res.json()) as {
          status: string;
          progress_pct: number;
          output_path?: string;
          encoder?: string;
          error?: string;
        };
        failures = 0;
        setExportProgress(job.progress_pct);
        if (job.status === "completed") {
          setExportStatus(`Hoàn tất (${job.encoder}): ${job.output_path}`);
          return;
        }
        if (job.status === "failed") {
          setExportStatus(`Lỗi FFmpeg: ${job.error ?? "unknown"}`);
          return;
        }
        setExportStatus(`Đang render (${job.encoder})... ${job.progress_pct}%`);
      } catch {
        failures += 1;
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    setExportStatus("Mất kết nối với Local Engine khi đang render.");
  }

  function moveScene(index: number, dir: -1 | 1) {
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
    if (!text || sending) return;
    setPrompt("");
    setSending(true);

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
      const lower = text.toLowerCase();
      if (lower.includes("cảnh") || lower.includes("scene")) {
        const scenes = await runSceneBreakdown();
        const reply: ChatMessage = {
          id: `m_a_${Date.now()}`,
          role: "assistant",
          content: `Tôi đã tách **${activeProject.name}** thành ${scenes.length} cảnh. Mở Studio Panel để chọn, sắp xếp hoặc chỉnh sửa từng cảnh.`,
          timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
          artifactCard: { title: "Scene Breakdown", subtitle: `${scenes.length} cảnh`, tab: "scenes" },
        };
        updateActiveChat((c) => ({ ...c, messages: [...c.messages, reply] }));
        setArtifactTab("scenes");
        setArtifactOpen(true);
      } else if (lower.includes("giọng") || lower.includes("voice") || lower.includes("vbee")) {
        await synthesizeVoice();
        const reply: ChatMessage = {
          id: `m_a_${Date.now()}`,
          role: "assistant",
          content: `Tôi đã tạo giọng đọc bằng **${voiceProvider}** (${voiceId}). Mở tab Voice để nghe thử hoặc đổi tốc độ đọc.`,
          timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
          artifactCard: { title: "Voiceover Synthesis", subtitle: voiceId, tab: "voice" },
        };
        updateActiveChat((c) => ({ ...c, messages: [...c.messages, reply] }));
        setArtifactTab("voice");
        setArtifactOpen(true);
      } else {
        const res = await generateScript(text);
        const reply: ChatMessage = {
          id: `m_a_${Date.now()}`,
          role: "assistant",
          content: `${res.full_script}\n\n— Đã trừ ${res.credits_used} AI credits (${res.provider}).`,
          timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
          artifactCard: { title: "AI Film Script", subtitle: `${res.lines.length} scenes · ${res.provider}`, tab: "script" },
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
      setSending(false);
    }
  }

  const QUICK_CHIPS = [
    { label: "Phân tích Scene Breakdown", icon: Layers, prompt: "Phân tích và tách cảnh tự động cho video nguồn" },
    { label: "Viết kịch bản tóm tắt 90s", icon: Sparkles, prompt: "Viết kịch bản tóm tắt 90s phong cách điện ảnh" },
    { label: "Tạo giọng đọc", icon: Mic, prompt: "Tạo giọng đọc tiếng Việt cho kịch bản hiện tại" },
    { label: "Mở Timeline & Export", icon: Scissors, action: () => { setArtifactTab("timeline"); setArtifactOpen(true); } },
  ];

  const isEmptyChat = activeChat.messages.length === 0;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#1b1a18] text-[#ecebe6]">
      {sidebarOpen && (
        <Sidebar
          projects={projects}
          activeProjectId={activeProject.id}
          activeChatId={activeChat.id}
          engine={engine}
          userLabel={userLabel}
          userPlan={userPlan}
          quotaLabel={quotaLabel}
          authStatus={authStatus}
          hwid={hwid}
          apiBase={API_BASE}
          onSelectChat={handleSelectChat}
          onNewChat={handleNewChat}
          onNewProject={handleNewProject}
          onDeleteProject={handleDeleteProject}
          onExportEsproj={handleExportEsproj}
          onImportEsproj={handleImportEsproj}
          onCollapse={() => setSidebarOpen(false)}
          onDesktopLogin={startDesktopLogin}
          onRefreshEngine={probeEngine}
        />
      )}

      {/* Center Claude-style Chat Canvas */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-white/[0.06] px-4">
          <div className="flex min-w-0 items-center gap-2">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="rounded-md p-1.5 text-[#9c9a92] hover:bg-white/[0.06] hover:text-white"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}
            <span className="truncate text-[13px] font-medium text-[#e5e3dc]">{activeChat.title}</span>
            <span className="rounded-md bg-white/[0.05] px-2 py-0.5 font-mono text-[10.5px] text-[#9c9a92]">
              {activeProject.name}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setArtifactOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] transition ${
              artifactOpen
                ? "border-[#d99b52]/40 bg-[#d99b52]/15 text-[#e5b869]"
                : "border-white/[0.08] bg-white/[0.03] text-[#c7c5bd] hover:bg-white/[0.07]"
            }`}
          >
            <PanelRightOpen className="h-3.5 w-3.5" />
            <span>Studio Panel</span>
          </button>
        </header>

        {offlineBanner && (
          <div className="mx-6 mt-3 flex items-center gap-2.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-2.5 text-[12.5px] text-amber-200">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span className="min-w-0 break-words">{offlineBanner}</span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6">
          {isEmptyChat ? (
            <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center pb-12 text-center">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl border border-[#d99b52]/35 bg-[#d99b52]/15 font-mono text-sm font-bold text-[#e5b869]">
                ES
              </div>
              <h1 className="text-[28px] font-medium tracking-tight text-[#f4f3ef]">
                Hôm nay ngài muốn dựng thước phim nào?
              </h1>
              <p className="mt-2 max-w-md text-[13.5px] text-[#9c9a92]">
                Local-first AI Director Studio · Đính kèm video nguồn hoặc YouTube URL, tách cảnh, viết kịch bản và lồng tiếng ngay tại đây.
              </p>

              <div className="mt-8 w-full rounded-2xl border border-white/[0.11] bg-[#242320] p-3 shadow-2xl">
                <textarea
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder="Mô tả phong cách tóm tắt, nhịp phim hoặc yêu cầu AI đạo diễn..."
                  className="w-full resize-none bg-transparent px-1 text-[14px] leading-relaxed text-[#f4f3ef] placeholder-[#7c7a73] outline-none"
                />
                <div className="mt-2 flex items-center justify-between border-t border-white/[0.06] pt-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => { setArtifactTab("scenes"); setArtifactOpen(true); }}
                      className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] text-[#b4b2aa] hover:bg-white/[0.06] hover:text-white"
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      <span className="max-w-[160px] truncate font-mono text-[11px]">
                        {activeChat.videoPath || "Attach video"}
                      </span>
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={!prompt.trim() || sending}
                    onClick={() => handleSend()}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#d99b52] text-black transition hover:bg-[#e5b869] disabled:opacity-35"
                  >
                    <ArrowUp className="h-4 w-4 stroke-[2.5]" />
                  </button>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {QUICK_CHIPS.map((chip) => {
                  const Icon = chip.icon;
                  return (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => (chip.action ? chip.action() : handleSend(chip.prompt))}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-[#21201d] px-3.5 py-1.5 text-[12px] text-[#c7c5bd] transition hover:border-[#d99b52]/40 hover:bg-[#2a2925] hover:text-white"
                    >
                      <Icon className="h-3.5 w-3.5 text-[#d99b52]" />
                      <span>{chip.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6 py-6">
              {activeChat.messages.map((m) => (
                <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[85%] space-y-2.5 ${
                      m.role === "user"
                        ? "rounded-2xl bg-[#2a2925] px-4 py-3 text-[14px] text-[#f4f3ef]"
                        : "text-[14px] leading-relaxed text-[#e6e4dc]"
                    }`}
                  >
                    {m.role === "assistant" && (
                      <div className="flex items-center gap-2 text-[11.5px] font-medium text-[#d99b52]">
                        <span>Erlang Shen</span>
                        <span className="text-[#7c7a73]">· {m.timestamp}</span>
                      </div>
                    )}
                    <div className="whitespace-pre-wrap">{m.content}</div>

                    {m.artifactCard && (
                      <button
                        type="button"
                        onClick={() => {
                          setArtifactTab(m.artifactCard!.tab);
                          setArtifactOpen(true);
                        }}
                        className="mt-2 flex w-full items-center justify-between rounded-xl border border-white/[0.1] bg-[#22211e] px-4 py-3 text-left transition hover:border-[#d99b52]/45 hover:bg-[#2a2925]"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#d99b52]/15 text-[#e5b869]">
                            <Film className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="text-[13px] font-medium text-[#f4f3ef]">{m.artifactCard.title}</div>
                            <div className="text-[11px] text-[#9c9a92]">{m.artifactCard.subtitle}</div>
                          </div>
                        </div>
                        <span className="text-[11.5px] font-medium text-[#e5b869]">Mở Studio →</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <div ref={endRef} />
            </div>
          )}
        </div>

        {!isEmptyChat && (
          <div className="shrink-0 px-6 pb-5 pt-2">
            <div className="mx-auto max-w-3xl rounded-2xl border border-white/[0.1] bg-[#242320] p-2.5 shadow-xl">
              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder="Nhắn tiếp cho Erlang Shen AI Director..."
                  className="flex-1 resize-none bg-transparent px-2 py-1 text-[13.5px] text-[#f4f3ef] placeholder-[#7c7a73] outline-none"
                />
                <button
                  type="button"
                  disabled={!prompt.trim() || sending}
                  onClick={() => handleSend()}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#d99b52] text-black transition hover:bg-[#e5b869] disabled:opacity-35"
                >
                  <ArrowUp className="h-4 w-4 stroke-[2.5]" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {artifactOpen && (
        <StudioArtifactPanel
          projectName={activeProject.name}
          videoPath={activeChat.videoPath}
          youtubeUrl={activeChat.youtubeUrl ?? ""}
          sceneThreshold={sceneThreshold}
          tab={artifactTab}
          scenes={activeChat.scenes}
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
          onChangeVideoPath={(val) => updateActiveChat((c) => ({ ...c, videoPath: val }))}
          onPickVideoFile={pickVideoFile}
          onChangeYoutubeUrl={(val) => updateActiveChat((c) => ({ ...c, youtubeUrl: val }))}
          onIngestYoutube={() => { ingestYoutube().catch(() => {}); }}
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
          onDetectScenes={() => { runSceneBreakdown().then(() => setOfflineBanner(null), (err) => setOfflineBanner(errorText(err))); }}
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
          onGenerateScript={() => { generateScript().then(() => setOfflineBanner(null), (err) => setOfflineBanner(errorText(err))); }}
          onChangeVoiceId={(id, provider) => {
            setVoiceId(id);
            setVoiceProvider(provider);
          }}
          onChangeVoiceSpeed={setVoiceSpeed}
          onSynthesizeVoice={() => { synthesizeVoice().catch(() => {}); }}
          onChangeExportSettings={(patch) =>
            updateActiveChat((c) => ({
              ...c,
              exportSettings: { ...(c.exportSettings ?? DEFAULT_EXPORT), ...patch },
            }))
          }
          onExportVideo={() => { exportVideo().catch((err) => { setExportProgress(null); setExportStatus(errorText(err)); }); }}
          onUndo={handleUndo}
          onRedo={handleRedo}
        />
      )}
    </div>
  );
}
