import { useState } from "react";
import {
  ChevronRight,
  Cpu,
  Download,
  Folder,
  FolderOpen,
  FolderPlus,
  LogIn,
  MessageSquare,
  PanelLeftClose,
  Plus,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
  CheckCircle2,
} from "lucide-react";
import type { EngineCapabilities, StudioProject } from "../types";

const CURRENT_APP_VERSION = "0.1.0";

interface ReleaseSummary {
  version: string;
  title: string;
  summary: string;
  downloadUrl?: string;
  sha256?: string;
}

interface SidebarProps {
  projects: StudioProject[];
  activeProjectId: string;
  activeChatId: string | null;
  engine: EngineCapabilities;
  userLabel: string | null;
  userPlan: string | null;
  quotaLabel: string | null;
  authStatus: string | null;
  hwid: string;
  apiBase: string;
  onSelectChat: (projectId: string, chatId: string) => void;
  onNewChat: () => void;
  onNewProject: () => void;
  onDeleteProject: (projectId: string) => void;
  onExportEsproj: () => void;
  onImportEsproj: (jsonText: string) => void;
  onCollapse: () => void;
  onDesktopLogin: () => void;
  onRefreshEngine: () => void;
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] ?? 0) > (pb[i] ?? 0)) return 1;
    if ((pa[i] ?? 0) < (pb[i] ?? 0)) return -1;
  }
  return 0;
}

export function Sidebar({
  projects,
  activeProjectId,
  activeChatId,
  engine,
  userLabel,
  userPlan,
  quotaLabel,
  authStatus,
  hwid,
  apiBase,
  onSelectChat,
  onNewChat,
  onNewProject,
  onDeleteProject,
  onExportEsproj,
  onImportEsproj,
  onCollapse,
  onDesktopLogin,
  onRefreshEngine,
}: SidebarProps) {
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({
    prj_01: true,
    prj_02: false,
  });
  const [updateState, setUpdateState] = useState<"idle" | "checking" | "latest" | "available" | "offline">("idle");
  const [latestRelease, setLatestRelease] = useState<ReleaseSummary | null>(null);

  function toggleProject(id: string) {
    setExpandedProjects((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function checkUpdates() {
    setUpdateState("checking");
    try {
      const res = await fetch(`${apiBase}/public/releases`, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) throw new Error("Release feed unavailable");
      const data = (await res.json()) as {
        items?: Array<{
          version: string;
          title: string;
          summary: string;
          is_latest?: boolean;
          artifacts?: Array<{ platform: string; download_url: string; sha256: string }>;
        }>;
      };
      const latest = data.items?.find((r) => r.is_latest) ?? data.items?.[0];
      if (!latest) {
        setUpdateState("latest");
        return;
      }
      const winArt = latest.artifacts?.find((a) => a.platform === "windows");
      setLatestRelease({
        version: latest.version,
        title: latest.title,
        summary: latest.summary,
        downloadUrl: winArt?.download_url,
        sha256: winArt?.sha256,
      });
      if (compareSemver(latest.version, CURRENT_APP_VERSION) > 0) {
        setUpdateState("available");
      } else {
        setUpdateState("latest");
      }
    } catch {
      setUpdateState("offline");
    }
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((txt) => onImportEsproj(txt)).catch(() => {});
    e.target.value = "";
  }

  return (
    <aside className="flex h-full w-[272px] shrink-0 flex-col border-r border-white/[0.08] bg-[#141413] select-none">
      {/* Top Brand + Collapse */}
      <div className="flex h-12 items-center justify-between px-3">
        <div className="flex items-center gap-2 px-1">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#d99b52]/20 font-mono text-[11px] font-bold text-[#e5b869]">
            ES
          </span>
          <span className="text-[13px] font-semibold tracking-wide text-[#ecebe6]">
            Erlang Shen
          </span>
        </div>
        <button
          type="button"
          onClick={onCollapse}
          title="Thu gọn sidebar"
          className="rounded-md p-1.5 text-[#9c9a92] transition hover:bg-white/[0.06] hover:text-[#ecebe6]"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Primary Actions */}
      <div className="space-y-1.5 px-3 pb-2">
        <button
          type="button"
          onClick={onNewChat}
          className="flex w-full items-center gap-2.5 rounded-lg border border-white/[0.08] bg-[#1f1e1c] px-3 py-2 text-[13px] font-medium text-[#ecebe6] transition hover:bg-[#2a2925]"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#d99b52] text-black">
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
          </span>
          <span>New Film Chat</span>
        </button>

        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={onNewProject}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.02] py-1.5 text-[11px] text-[#c7c5bd] hover:bg-white/[0.06]"
          >
            <FolderPlus className="h-3.5 w-3.5 text-[#d99b52]" />
            <span>New Project</span>
          </button>
          <button
            type="button"
            onClick={onExportEsproj}
            title="Xuất .esproj"
            className="flex items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-1.5 text-[11px] text-[#c7c5bd] hover:bg-white/[0.06]"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <label
            title="Nhập .esproj"
            className="flex cursor-pointer items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-1.5 text-[11px] text-[#c7c5bd] hover:bg-white/[0.06]"
          >
            <Upload className="h-3.5 w-3.5" />
            <input type="file" accept=".esproj,.json" onChange={handleImportFile} className="hidden" />
          </label>
        </div>
      </div>

      {/* Scrollable Projects & Recents */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-5">
        <div>
          <div className="px-2 pb-1.5 text-[11px] font-medium text-[#7c7a73]">
            Projects ({projects.length})
          </div>
          <div className="space-y-0.5">
            {projects.map((prj) => {
              const isOpen = expandedProjects[prj.id] ?? prj.id === activeProjectId;
              return (
                <div key={prj.id}>
                  <div className="group flex items-center justify-between rounded-lg px-2 py-1.5 text-left text-[13px] text-[#d6d4cd] transition hover:bg-white/[0.05]">
                    <button
                      type="button"
                      onClick={() => toggleProject(prj.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <ChevronRight
                        className={`h-3 w-3 shrink-0 text-[#7c7a73] transition-transform ${
                          isOpen ? "rotate-90" : ""
                        }`}
                      />
                      {isOpen ? (
                        <FolderOpen className="h-4 w-4 shrink-0 text-[#d99b52]" />
                      ) : (
                        <Folder className="h-4 w-4 shrink-0 text-[#9c9a92]" />
                      )}
                      <span className="truncate font-medium">{prj.name}</span>
                    </button>
                    <div className="flex items-center gap-1">
                      {!prj.online && (
                        <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-[#9c9a92]">
                          Offline
                        </span>
                      )}
                      {projects.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteProject(prj.id)}
                          title="Xóa dự án"
                          className="hidden rounded p-0.5 text-[#7c7a73] hover:text-red-400 group-hover:block"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {isOpen && (
                    <div className="mt-0.5 ml-5 space-y-0.5 border-l border-white/[0.07] pl-2">
                      {prj.chats.map((chat) => {
                        const selected = prj.id === activeProjectId && chat.id === activeChatId;
                        return (
                          <button
                            key={chat.id}
                            type="button"
                            onClick={() => onSelectChat(prj.id, chat.id)}
                            className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px] transition ${
                              selected
                                ? "bg-white/[0.09] font-medium text-[#f4f3ef]"
                                : "text-[#9c9a92] hover:bg-white/[0.04] hover:text-[#ecebe6]"
                            }`}
                          >
                            <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-70" />
                            <span className="truncate">{chat.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <div className="px-2 pb-1.5 text-[11px] font-medium text-[#7c7a73]">Recents</div>
          <div className="space-y-0.5">
            {projects.flatMap((p) =>
              p.chats.map((c) => {
                const selected = p.id === activeProjectId && c.id === activeChatId;
                return (
                  <button
                    key={`rec-${c.id}`}
                    type="button"
                    onClick={() => onSelectChat(p.id, c.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[12.5px] transition ${
                      selected
                        ? "bg-white/[0.08] text-[#f4f3ef]"
                        : "text-[#9c9a92] hover:bg-white/[0.04] hover:text-[#ecebe6]"
                    }`}
                  >
                    <span className="truncate">{c.title}</span>
                    {!p.online && <span className="ml-2 text-[10px] text-[#7c7a73]">Offline</span>}
                  </button>
                );
              }),
            )}
          </div>
        </div>
      </div>

      {/* Footer Pills (Real Update Check + Engine Capabilities + Account) */}
      <div className="space-y-2 border-t border-white/[0.07] p-3">
        <button
          type="button"
          onClick={checkUpdates}
          className="flex w-full flex-col gap-1 rounded-lg border border-white/[0.08] bg-[#1e1d1b] px-3 py-2 text-left text-[12px] text-[#dcdad2] transition hover:bg-[#272623]"
        >
          <span className="flex items-center gap-2">
            {updateState === "latest" ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Download className="h-3.5 w-3.5 text-[#d99b52]" />
            )}
            <span>
              {updateState === "checking"
                ? "Checking releases..."
                : updateState === "available"
                  ? `Update Available · ${latestRelease?.version}`
                  : updateState === "latest"
                    ? `Up to date · v${CURRENT_APP_VERSION}`
                    : updateState === "offline"
                      ? `Feed offline · v${CURRENT_APP_VERSION}`
                      : `Check Updates · v${CURRENT_APP_VERSION}`}
            </span>
          </span>
          {updateState === "available" && latestRelease?.sha256 && (
            <span className="truncate font-mono text-[9.5px] text-[#9c9a92]">
              SHA256: {latestRelease.sha256.slice(0, 18)}...
            </span>
          )}
        </button>

        {/* Local Engine status & capabilities */}
        <div className="space-y-1.5 rounded-lg bg-white/[0.02] px-2 py-1.5 text-[11px] text-[#9c9a92]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              {engine.online ? (
                <Wifi className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-amber-400" />
              )}
              <span>Engine: {engine.online ? "Online" : "Offline"}</span>
            </span>
            <button
              type="button"
              onClick={onRefreshEngine}
              className="text-[10px] text-[#7c7a73] hover:text-[#ecebe6]"
            >
              Check
            </button>
          </div>
          {engine.online && (
            <div className="flex flex-wrap gap-1 font-mono text-[9.5px]">
              <span className={`rounded px-1.5 py-0.5 ${engine.ffmpegAvailable ? "bg-emerald-500/15 text-emerald-300" : "bg-white/5 text-[#7c7a73]"}`}>
                FFmpeg
              </span>
              <span className={`rounded px-1.5 py-0.5 ${engine.ytDlpAvailable ? "bg-emerald-500/15 text-emerald-300" : "bg-white/5 text-[#7c7a73]"}`}>
                yt-dlp
              </span>
              <span className={`rounded px-1.5 py-0.5 ${engine.whisperAvailable ? "bg-emerald-500/15 text-emerald-300" : "bg-white/5 text-[#7c7a73]"}`}>
                ASR
              </span>
              <span className="inline-flex items-center gap-0.5 rounded bg-white/[0.06] px-1.5 py-0.5 text-[#dcdad2]">
                <Cpu className="h-2.5 w-2.5" />
                {engine.recommendedEncoder}
              </span>
            </div>
          )}
        </div>

        {/* Account / Browser Sign-in Pill */}
        <button
          type="button"
          onClick={onDesktopLogin}
          title={`HWID: ${hwid}`}
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition hover:bg-white/[0.06]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#2c2b27] text-[11px] font-semibold text-[#e5b869]">
              {userLabel ? userLabel.slice(0, 2).toUpperCase() : <LogIn className="h-3.5 w-3.5" />}
            </div>
            <div className="min-w-0">
              <div className="truncate text-[12.5px] font-medium text-[#ecebe6]">
                {userLabel ?? "Đăng nhập trình duyệt"}
              </div>
              <div className="truncate text-[10.5px] text-[#8d8b83]">
                {quotaLabel ?? authStatus ?? `HWID · ${hwid.slice(0, 10)}`}
              </div>
            </div>
          </div>
          <span className="rounded bg-[#d99b52]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#e5b869]">
            {userPlan ? userPlan : userLabel ? "FREE" : "SIGN IN"}
          </span>
        </button>
      </div>
    </aside>
  );
}
