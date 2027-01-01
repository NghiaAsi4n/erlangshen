import { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Download,
  Ellipsis,
  FolderPlus,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
  type LucideIcon,
} from "lucide-react";
import type { EngineCapabilities, StudioProject } from "../types";
import { WEATHER_CITIES, type WeatherCity } from "../weather";
import { Menu, MenuDivider, MenuHeading, MenuItem } from "./Menu";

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
  activeChatId: string;
  busyChatId: string | null;
  engine: EngineCapabilities;
  userLabel: string | null;
  userPlan: string | null;
  quotaLabel: string | null;
  authStatus: string | null;
  hwid: string;
  weatherCity: WeatherCity | null;
  apiBase: string;
  onSelectChat: (projectId: string, chatId: string) => void;
  onNewChat: () => void;
  onNewProject: () => void;
  onDeleteProject: (projectId: string) => void;
  onExport: () => void;
  onImport: () => void;
  onDesktopLogin: () => void;
  onSignOut: () => void;
  onRefreshEngine: () => void;
  onChangeWeatherCity: (city: WeatherCity | null) => void;
}

const ROW = "flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-left text-[14px] text-ink hover:bg-hover";

function NavButton({ icon: Icon, label, primary, onClick }: { icon: LucideIcon; label: string; primary?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`${ROW} ${primary ? "bg-active hover:bg-active" : ""}`}>
      <Icon className="h-[17px] w-[17px] shrink-0" strokeWidth={1.75} />
      <span className="truncate">{label}</span>
    </button>
  );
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
  busyChatId,
  engine,
  userLabel,
  userPlan,
  quotaLabel,
  authStatus,
  hwid,
  weatherCity,
  apiBase,
  onSelectChat,
  onNewChat,
  onNewProject,
  onDeleteProject,
  onExport,
  onImport,
  onDesktopLogin,
  onSignOut,
  onRefreshEngine,
  onChangeWeatherCity,
}: SidebarProps) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  /** null while the search box is closed. */
  const [query, setQuery] = useState<string | null>(null);
  const [updateState, setUpdateState] = useState<"idle" | "checking" | "latest" | "available" | "offline">("idle");
  const [latestRelease, setLatestRelease] = useState<ReleaseSummary | null>(null);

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

  const needle = (query ?? "").trim().toLowerCase();
  const visibleProjects = projects
    .map((p) => ({
      ...p,
      chats: p.name.toLowerCase().includes(needle) ? p.chats : p.chats.filter((c) => c.title.toLowerCase().includes(needle)),
    }))
    .filter((p) => !needle || p.chats.length > 0);

  const updateLabel = {
    idle: "Kiểm tra cập nhật",
    checking: "Đang kiểm tra...",
    latest: "Đang dùng bản mới nhất",
    available: `Có bản mới ${latestRelease?.version ?? ""}`,
    offline: "Không tải được thông tin cập nhật",
  }[updateState];

  return (
    <aside className="flex h-full w-[248px] shrink-0 flex-col border-r border-line bg-rail select-none">
      <nav className="space-y-0.5 px-2 pt-2">
        <NavButton icon={Plus} label="Phiên mới" primary onClick={onNewChat} />
        {query === null ? (
          <NavButton icon={Search} label="Tìm kiếm" onClick={() => setQuery("")} />
        ) : (
          <div className="flex h-9 items-center gap-3 rounded-lg border border-line bg-canvas px-2.5 focus-within:border-link">
            <Search className="h-[17px] w-[17px] shrink-0 text-muted" strokeWidth={1.75} />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setQuery(null);
              }}
              placeholder="Tìm phiên, dự án"
              aria-label="Tìm phiên, dự án"
              className="min-w-0 flex-1 bg-transparent text-[14px] placeholder-faint outline-none"
            />
            <button type="button" aria-label="Đóng tìm kiếm" onClick={() => setQuery(null)} className="rounded p-0.5 text-muted hover:text-ink">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <NavButton icon={FolderPlus} label="Dự án mới" onClick={onNewProject} />
        <NavButton icon={Upload} label="Nhập .esproj" onClick={onImport} />
        <NavButton icon={Download} label="Xuất .esproj" onClick={onExport} />
        <Menu
          label="Thêm"
          trigger={
            <>
              <Ellipsis className="h-[17px] w-[17px] shrink-0" strokeWidth={1.75} />
              <span>Thêm</span>
            </>
          }
          triggerClassName={ROW}
          side="bottom"
          popoverClassName="w-full"
        >
          {() => (
            <>
              <MenuItem
                icon={updateState === "latest" ? CheckCircle2 : Download}
                label={updateLabel}
                hint={
                  updateState === "available" && latestRelease?.sha256
                    ? `SHA256: ${latestRelease.sha256.slice(0, 18)}...`
                    : `Phiên bản hiện tại: ${CURRENT_APP_VERSION}`
                }
                onClick={checkUpdates}
              />
              <MenuItem
                icon={RefreshCw}
                label="Kiểm tra Local Engine"
                hint={engine.online ? "Đang chạy" : "Chưa kết nối"}
                onClick={onRefreshEngine}
              />
              <MenuDivider />
              <MenuHeading>Thời tiết trong lời chào</MenuHeading>
              <MenuItem label="Tắt" checked={weatherCity === null} onClick={() => onChangeWeatherCity(null)} />
              {(Object.keys(WEATHER_CITIES) as WeatherCity[]).map((city) => (
                <MenuItem key={city} label={WEATHER_CITIES[city].label} checked={city === weatherCity} onClick={() => onChangeWeatherCity(city)} />
              ))}
            </>
          )}
        </Menu>
      </nav>

      <div className="mt-4 flex-1 space-y-3 overflow-y-auto px-2 pb-3">
        {needle && visibleProjects.length === 0 && (
          <p className="px-2.5 text-[13px] text-faint">Không tìm thấy phiên nào.</p>
        )}
        {visibleProjects.map((prj) => {
          const open = Boolean(needle) || !collapsed[prj.id];
          return (
            <section key={prj.id}>
              <div className="group flex h-8 items-center gap-1 px-2.5 text-[12.5px] text-faint">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setCollapsed((prev) => ({ ...prev, [prj.id]: !prev[prj.id] }))}
                  className="flex min-w-0 items-center gap-1.5 hover:text-ink"
                >
                  <span className="truncate">{prj.name}</span>
                  <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? "" : "-rotate-90"}`} />
                </button>
                {!prj.online && <span className="shrink-0">· Offline</span>}
                <span className="flex-1" />
                {projects.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteProject(prj.id)}
                    title="Xóa dự án"
                    aria-label={`Xóa dự án ${prj.name}`}
                    className="rounded p-0.5 opacity-0 group-hover:opacity-100 hover:text-danger focus-visible:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              {open &&
                prj.chats.map((chat) => {
                  const selected = prj.id === activeProjectId && chat.id === activeChatId;
                  return (
                    <button
                      key={chat.id}
                      type="button"
                      aria-current={selected || undefined}
                      onClick={() => onSelectChat(prj.id, chat.id)}
                      className={`${ROW} ${selected ? "bg-hover" : ""}`}
                    >
                      <span className="min-w-0 flex-1 truncate">{chat.title}</span>
                      {chat.id === busyChatId && <span title="Đang xử lý" className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-link" />}
                    </button>
                  );
                })}
            </section>
          );
        })}
      </div>

      <div className="flex items-center gap-1 border-t border-line p-2">
        <Menu
          label="Tài khoản"
          className="min-w-0 flex-1"
          trigger={
            <>
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink text-[10px] font-semibold text-white">
                {userLabel ? userLabel.slice(0, 2).toUpperCase() : <LogIn className="h-3 w-3" />}
              </span>
              <span className="min-w-0 flex-1 truncate">
                {userLabel ?? "Chưa đăng nhập"}
                {userPlan && <span className="text-[12.5px] text-faint capitalize"> · {userPlan}</span>}
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" />
            </>
          }
          triggerClassName={`${ROW} gap-2.5 px-2`}
          side="top"
          popoverClassName="w-[230px]"
        >
          {(close) => (
            <>
              {quotaLabel && <MenuHeading>{quotaLabel}</MenuHeading>}
              {authStatus && <MenuHeading>{authStatus}</MenuHeading>}
              <div title={hwid} className="truncate px-2.5 pt-1 pb-1.5 font-mono text-[11px] text-faint">
                {hwid}
              </div>
              <MenuDivider />
              {userLabel ? (
                <MenuItem icon={LogOut} label="Đăng xuất" onClick={() => { close(); onSignOut(); }} />
              ) : (
                <MenuItem icon={LogIn} label="Đăng nhập bằng trình duyệt" onClick={onDesktopLogin} />
              )}
            </>
          )}
        </Menu>
        <button
          type="button"
          onClick={onRefreshEngine}
          title={`Local Engine: ${engine.online ? "đang chạy" : "chưa kết nối"}`}
          aria-label="Kiểm tra Local Engine"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-hover"
        >
          <span className={`h-3.5 w-3.5 rounded-full border-2 ${engine.online ? "border-emerald-600" : "border-[#cfcfca]"}`} />
        </button>
      </div>
    </aside>
  );
}
