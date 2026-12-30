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
import type { ArtifactTab, ChatMessage, StudioProject } from "./types";

const API_BASE = "http://localhost:8080/api/v1";
const WEB_BASE = "http://localhost:3000";
const LOCAL_ENGINE = "http://127.0.0.1:18920";

const INITIAL_PROJECTS: StudioProject[] = [
  {
    id: "prj_01",
    name: "Black Myth: Erlang Cut",
    serverLabel: "Local Workstation",
    online: true,
    chats: [
      {
        id: "chat_01",
        title: "Tóm tắt 90s phong cách điện ảnh",
        updatedAt: "Vừa xong",
        videoPath: "D:/Footage/erlang_raw.mp4",
        messages: [],
        scenes: [
          { index: 1, start_ms: 0, end_ms: 11500, summary: "Wide establishing shot across misty cliffs", selected: true },
          { index: 2, start_ms: 11500, end_ms: 26400, summary: "Close-up confrontation in golden light", selected: true },
          { index: 3, start_ms: 26400, end_ms: 42000, summary: "Final crescendo & title reveal", selected: true },
        ],
        scriptText: "",
      },
    ],
  },
  {
    id: "prj_02",
    name: "Documentary Ep.04",
    serverLabel: "Studio NAS Node",
    online: false,
    chats: [
      {
        id: "chat_02",
        title: "Rough cut narration draft",
        updatedAt: "Hôm qua",
        videoPath: "//nas/films/ep04.mov",
        messages: [],
        scenes: [],
        scriptText: "",
      },
    ],
  },
];

export function App() {
  const [projects, setProjects] = useState<StudioProject[]>(INITIAL_PROJECTS);
  const [activeProjectId, setActiveProjectId] = useState("prj_01");
  const [activeChatId, setActiveChatId] = useState<string | null>("chat_01");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [artifactOpen, setArtifactOpen] = useState(false);
  const [artifactTab, setArtifactTab] = useState<ArtifactTab>("scenes");

  const [prompt, setPrompt] = useState("");
  const [model, setModel] = useState("gemini-4-hydrogen");
  const [sending, setSending] = useState(false);

  const [engineOnline, setEngineOnline] = useState(false);
  const [ffmpegReady, setFfmpegReady] = useState(false);
  const [hwid, setHwid] = useState("win64-local-dev-hwid");
  const [userLabel, setUserLabel] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<string | null>(null);
  const [offlineBanner, setOfflineBanner] = useState<string | null>(null);

  const [voiceId, setVoiceId] = useState("hn_male_phuthang_news_48k-fhg");
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const activeChat = activeProject.chats.find((c) => c.id === activeChatId) ?? activeProject.chats[0];

  async function probeEngine() {
    try {
      const r = await fetch(`${LOCAL_ENGINE}/health`, { signal: AbortSignal.timeout(1500) });
      if (r.ok) {
        const data = (await r.json()) as { ffmpeg_available?: boolean };
        setEngineOnline(true);
        setFfmpegReady(Boolean(data.ffmpeg_available));
        return;
      }
    } catch {
      // ignore
    }
    setEngineOnline(false);
    setFfmpegReady(false);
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
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeChat?.messages.length]);

  function updateActiveChat(updater: (chat: typeof activeChat) => typeof activeChat) {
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
    const newChat = {
      id: newId,
      title: "Phiên dựng phim mới",
      updatedAt: "Vừa xong",
      videoPath: "D:/Footage/new_film.mp4",
      messages: [],
      scenes: activeChat.scenes,
      scriptText: "",
    };
    setProjects((prev) =>
      prev.map((p) => (p.id === "prj_01" ? { ...p, chats: [newChat, ...p.chats] } : p)),
    );
    setActiveProjectId("prj_01");
    setActiveChatId(newId);
    setOfflineBanner(null);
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
          user?: { email: string; display_name?: string };
        };
        if (st.status === "authorized" && st.access_token) {
          await fetch(`${API_BASE}/auth/devices/register`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${st.access_token}`,
            },
            body: JSON.stringify({
              hwid,
              device_name: "Erlang Shen Desktop",
              platform: "windows",
              arch: "x64",
              app_version: "v0.1.0",
            }),
          }).catch(() => {});
          setUserLabel(st.user?.display_name || st.user?.email || "Authenticated");
          setAuthStatus("Licensed · Active");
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

  async function runSceneBreakdown() {
    if (!engineOnline) return;
    const res = await fetch(`${LOCAL_ENGINE}/projects/${activeProject.id}/scenes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ video_path: activeChat.videoPath, threshold: 0.3 }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        scenes: Array<{ index: number; start_ms: number; end_ms: number; summary: string }>;
      };
      updateActiveChat((c) => ({ ...c, scenes: data.scenes.map((s) => ({ ...s, selected: true })) }));
    }
  }

  async function generateScript(customPrompt = "") {
    const res = await fetch(`${API_BASE}/ai/script/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        project_title: activeProject.name,
        language: "vi",
        tone: "cinematic",
        scenes: activeChat.scenes.filter((s) => s.selected),
        custom_prompt: customPrompt,
      }),
    });
    if (!res.ok) throw new Error("Không thể kết nối AI Gateway (:8080)");
    const data = (await res.json()) as { full_script: string; lines: unknown[]; credits_used: number };
    updateActiveChat((c) => ({ ...c, scriptText: data.full_script }));
    return data;
  }

  async function synthesizeVoice() {
    setVoiceStatus("Đang tạo giọng đọc...");
    const res = await fetch(`${API_BASE}/ai/voice/synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: activeChat.scriptText || "Erlang Shen Studio narration preview.",
        provider: "vbee",
        voice_id: voiceId,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { estimated_duration_ms: number; mode: string };
      setVoiceStatus(`Sẵn sàng (${(data.estimated_duration_ms / 1000).toFixed(1)}s · ${data.mode})`);
    } else {
      setVoiceStatus("Không thể gọi AI Gateway");
    }
  }

  async function exportVideo() {
    if (!engineOnline) {
      setExportStatus("Local Engine đang Offline.");
      return;
    }
    setExportStatus("Đang gửi lệnh render FFmpeg...");
    const res = await fetch(`${LOCAL_ENGINE}/projects/${activeProject.id}/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source_path: activeChat.videoPath,
        output_path: `${activeProject.id}_final.mp4`,
        clips: activeChat.scenes.filter((s) => s.selected).map((s) => ({ start_ms: s.start_ms, end_ms: s.end_ms })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setExportStatus(
      res.ok
        ? `Hoàn tất: ${(data as { output_path?: string }).output_path}`
        : (data as { detail?: string }).detail ?? "Export thất bại",
    );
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
        await runSceneBreakdown();
        const reply: ChatMessage = {
          id: `m_a_${Date.now()}`,
          role: "assistant",
          content: `Tôi đã hoàn tất phân tích phân cảnh cho **${activeProject.name}** (${activeChat.scenes.length} cảnh chính). Ngài có thể bấm vào thẻ Studio bên dưới để chọn hoặc bỏ bớt từng shot hình.`,
          timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
          artifactCard: { title: "Scene Breakdown", subtitle: `${activeChat.scenes.length} detected shots`, tab: "scenes" },
        };
        updateActiveChat((c) => ({ ...c, messages: [...c.messages, reply] }));
        setArtifactTab("scenes");
        setArtifactOpen(true);
      } else if (lower.includes("giọng") || lower.includes("voice") || lower.includes("vbee")) {
        await synthesizeVoice();
        const reply: ChatMessage = {
          id: `m_a_${Date.now()}`,
          role: "assistant",
          content: `Tôi đã tổng hợp giọng đọc mẫu qua **Vbee TTS** (${voiceId}). Mở tab Voice trong Studio Panel để đổi giọng đọc hoặc điều chỉnh nhịp độ.`,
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
          content: `${res.full_script}\n\n— Đã trừ ${res.credits_used} AI credits. Ngài có thể mở Studio Panel để chỉnh sửa kịch bản, tạo giọng đọc Vbee hoặc xuất MP4.`,
          timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
          artifactCard: { title: "AI Film Script", subtitle: `${res.lines.length} scenes · ${model}`, tab: "script" },
        };
        updateActiveChat((c) => ({ ...c, messages: [...c.messages, reply] }));
        setArtifactTab("script");
        setArtifactOpen(true);
      }
    } catch (err) {
      const errMsg: ChatMessage = {
        id: `m_e_${Date.now()}`,
        role: "assistant",
        content: err instanceof Error ? err.message : "Đã xảy ra lỗi khi gọi AI Gateway.",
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
    { label: "Tạo giọng đọc Vbee", icon: Mic, prompt: "Tạo giọng đọc Vbee tiếng Việt cho kịch bản hiện tại" },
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
          engineOnline={engineOnline}
          userLabel={userLabel}
          authStatus={authStatus}
          hwid={hwid}
          onSelectChat={handleSelectChat}
          onNewChat={handleNewChat}
          onCollapse={() => setSidebarOpen(false)}
          onDesktopLogin={startDesktopLogin}
          onRefreshEngine={probeEngine}
        />
      )}

      {/* Center Claude-style Chat Canvas */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Minimal Topbar */}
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

        {/* Offline project notice */}
        {offlineBanner && (
          <div className="mx-6 mt-3 flex items-center gap-2.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-2.5 text-[12.5px] text-amber-200">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>{offlineBanner}</span>
          </div>
        )}

        {/* Messages or Claude-style Welcome Screen */}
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
                Local-first AI Director Studio · Đính kèm video nguồn, tách cảnh, viết kịch bản và lồng tiếng Vbee ngay tại đây.
              </p>

              {/* Centered Composer */}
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
                <div className="mt-2 flex items-center justify-between pt-2 border-t border-white/[0.06]">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => { setArtifactTab("scenes"); setArtifactOpen(true); }}
                      className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] text-[#b4b2aa] hover:bg-white/[0.06] hover:text-white"
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      <span className="max-w-[160px] truncate font-mono text-[11px]">{activeChat.videoPath}</span>
                    </button>
                    <select
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      className="rounded-lg bg-transparent px-2 py-1 text-[11.5px] text-[#9c9a92] outline-none hover:bg-white/[0.05]"
                    >
                      <option value="gemini-4-hydrogen" className="bg-[#242320]">Gemini 4 Hydrogen</option>
                      <option value="local-whisper-v3" className="bg-[#242320]">Local ASR + Script</option>
                    </select>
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

              {/* Quick Action Chips */}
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

                    {/* Clickable Claude-style Artifact Card */}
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

        {/* Bottom Sticky Composer when chat has messages */}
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

      {/* Right Split-View Studio Artifact Panel */}
      {artifactOpen && (
        <StudioArtifactPanel
          projectName={activeProject.name}
          videoPath={activeChat.videoPath}
          tab={artifactTab}
          scenes={activeChat.scenes}
          scriptText={activeChat.scriptText}
          voiceId={voiceId}
          voiceStatus={voiceStatus}
          exportStatus={exportStatus}
          ffmpegReady={ffmpegReady}
          onChangeTab={setArtifactTab}
          onClose={() => setArtifactOpen(false)}
          onToggleScene={(idx) =>
            updateActiveChat((c) => ({
              ...c,
              scenes: c.scenes.map((s) => (s.index === idx ? { ...s, selected: !s.selected } : s)),
            }))
          }
          onDetectScenes={runSceneBreakdown}
          onChangeScript={(val) => updateActiveChat((c) => ({ ...c, scriptText: val }))}
          onGenerateScript={() => { generateScript().catch(() => {}); }}
          onChangeVoiceId={setVoiceId}
          onSynthesizeVoice={synthesizeVoice}
          onExportVideo={exportVideo}
        />
      )}
    </div>
  );
}
