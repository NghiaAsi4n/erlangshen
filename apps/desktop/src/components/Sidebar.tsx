import { useState } from "react";
import {
  ChevronRight,
  Download,
  Folder,
  FolderOpen,
  LogIn,
  MessageSquare,
  PanelLeftClose,
  Plus,
  RotateCw,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { StudioProject } from "../types";

interface SidebarProps {
  projects: StudioProject[];
  activeProjectId: string;
  activeChatId: string | null;
  engineOnline: boolean;
  userLabel: string | null;
  authStatus: string | null;
  hwid: string;
  onSelectChat: (projectId: string, chatId: string) => void;
  onNewChat: () => void;
  onCollapse: () => void;
  onDesktopLogin: () => void;
  onRefreshEngine: () => void;
}

export function Sidebar({
  projects,
  activeProjectId,
  activeChatId,
  engineOnline,
  userLabel,
  authStatus,
  hwid,
  onSelectChat,
  onNewChat,
  onCollapse,
  onDesktopLogin,
  onRefreshEngine,
}: SidebarProps) {
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({
    prj_01: true,
    prj_02: false,
  });
  const [updateState, setUpdateState] = useState<"idle" | "downloading" | "ready">("idle");
  const [updateProgress, setUpdateProgress] = useState(0);

  function toggleProject(id: string) {
    setExpandedProjects((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function startUpdate() {
    if (updateState === "downloading") return;
    if (updateState === "ready") {
      setUpdateState("idle");
      setUpdateProgress(0);
      return;
    }
    setUpdateState("downloading");
    setUpdateProgress(12);
    const timer = window.setInterval(() => {
      setUpdateProgress((p) => {
        if (p >= 100) {
          window.clearInterval(timer);
          setUpdateState("ready");
          return 100;
        }
        return Math.min(100, p + 22);
      });
    }, 350);
  }

  const radius = 6.5;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (updateProgress / 100) * circumference;

  return (
    <aside className="flex h-full w-[268px] shrink-0 flex-col border-r border-white/[0.08] bg-[#141413] select-none">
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

      {/* New Chat Button (Claude style) */}
      <div className="px-3 pb-2">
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
      </div>

      {/* Scrollable Projects & Recents */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-5">
        {/* Projects Tree */}
        <div>
          <div className="px-2 pb-1.5 text-[11px] font-medium text-[#7c7a73]">Projects</div>
          <div className="space-y-0.5">
            {projects.map((prj) => {
              const isOpen = Boolean(expandedProjects[prj.id]);
              return (
                <div key={prj.id}>
                  <button
                    type="button"
                    onClick={() => toggleProject(prj.id)}
                    className="group flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[13px] text-[#d6d4cd] transition hover:bg-white/[0.05]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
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
                    </span>
                    {!prj.online && (
                      <span className="ml-2 shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-[#9c9a92]">
                        Offline
                      </span>
                    )}
                  </button>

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

        {/* Recents */}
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

      {/* Footer Pills (Update Now + Engine Status + Account) */}
      <div className="space-y-2 border-t border-white/[0.07] p-3">
        {/* Update Now pill with progress ring */}
        <button
          type="button"
          onClick={startUpdate}
          className="flex w-full items-center justify-between rounded-lg border border-white/[0.08] bg-[#1e1d1b] px-3 py-2 text-[12px] text-[#dcdad2] transition hover:bg-[#272623]"
        >
          <span className="flex items-center gap-2">
            {updateState === "downloading" ? (
              <svg className="h-4 w-4 -rotate-90" viewBox="0 0 16 16">
                <circle cx="8" cy="8" r={radius} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="2" />
                <circle
                  cx="8"
                  cy="8"
                  r={radius}
                  fill="none"
                  stroke="#d99b52"
                  strokeWidth="2"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="round"
                />
              </svg>
            ) : updateState === "ready" ? (
              <RotateCw className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Download className="h-3.5 w-3.5 text-[#d99b52]" />
            )}
            <span>
              {updateState === "downloading"
                ? `Updating ${updateProgress}%`
                : updateState === "ready"
                  ? "Restart Erlang Shen"
                  : "Update Now · v0.1.0"}
            </span>
          </span>
        </button>

        {/* Local Engine status row */}
        <div className="flex items-center justify-between rounded-lg px-2 py-1 text-[11px] text-[#9c9a92]">
          <span className="flex items-center gap-1.5">
            {engineOnline ? (
              <Wifi className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-amber-400" />
            )}
            <span>Local Engine: {engineOnline ? "Online" : "Offline"}</span>
          </span>
          <button
            type="button"
            onClick={onRefreshEngine}
            className="text-[10px] text-[#7c7a73] hover:text-[#ecebe6]"
          >
            Check
          </button>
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
                {authStatus ?? `HWID · ${hwid.slice(0, 10)}`}
              </div>
            </div>
          </div>
          <span className="rounded bg-[#d99b52]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#e5b869]">
            {userLabel ? "PRO" : "SIGN IN"}
          </span>
        </button>
      </div>
    </aside>
  );
}
