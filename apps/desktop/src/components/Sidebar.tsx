import { useState } from "react";
import {
  ChevronDown,
  Download,
  Ellipsis,
  Folders,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
  type LucideIcon,
} from "lucide-react";
import type { EngineCapabilities, ProjectChat, StudioProject } from "../types";
import { t } from "../i18n";
import { AccountMenu, type AccountMenuProps } from "./AccountMenu";
import { ChatMenu, TitleInput, type ChatActions } from "./ChatMenu";
import { Menu, MenuItem } from "./Menu";
import { SidebarResizer } from "./SidebarResizer";
import { firstChat } from "../studio";

interface SidebarProps extends AccountMenuProps {
  width: number;
  onResize: (width: number) => void;
  /** Null while the search box is closed. */
  query: string | null;
  onChangeQuery: (query: string | null) => void;
  projects: StudioProject[];
  activeProjectId: string;
  activeChatId: string;
  busyChatId: string | null;
  chatActions: ChatActions;
  engine: EngineCapabilities;
  onSelectChat: (projectId: string, chatId: string) => void;
  onNewChat: () => void;
  onNewProject: () => void;
  onDeleteProject: (projectId: string) => void;
  onExport: () => void;
  onImport: () => void;
  onRefreshEngine: () => void;
}

const ROW = "flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-left text-[14px] text-ink hover:bg-hover";
const NAV_ICON = "h-[17px] w-[17px] shrink-0";

function NavButton({ icon: Icon, label, shortcut, onClick }: { icon: LucideIcon; label: string; shortcut: string; onClick: () => void }) {
  return (
    <button type="button" aria-keyshortcuts={shortcut.replace("Ctrl", "Control")} onClick={onClick} className={`group/nav ${ROW}`}>
      <Icon className={NAV_ICON} strokeWidth={1.75} />
      <span className="flex-1 truncate">{label}</span>
      <span className="shrink-0 text-[12.5px] text-faint opacity-0 group-hover/nav:opacity-100 group-focus-visible/nav:opacity-100">{shortcut}</span>
    </button>
  );
}

export function Sidebar({
  width,
  onResize,
  query,
  onChangeQuery: setQuery,
  projects,
  activeProjectId,
  activeChatId,
  busyChatId,
  chatActions,
  engine,
  onSelectChat,
  onNewChat,
  onNewProject,
  onDeleteProject,
  onExport,
  onImport,
  onRefreshEngine,
  ...account
}: SidebarProps) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const [archiveOpen, setArchiveOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);

  const needle = (query ?? "").trim().toLowerCase();
  const visibleProjects = projects
    .map((p) => ({
      ...p,
      chats: p.name.toLowerCase().includes(needle) ? p.chats : p.chats.filter((c) => c.title.toLowerCase().includes(needle)),
    }))
    .filter((p) => !needle || p.chats.length > 0);
  const rows = visibleProjects.flatMap((project) => project.chats.map((chat) => ({ project, chat })));
  const pinned = rows.filter(({ chat }) => chat.pinned && !chat.archived);
  const archived = rows.filter(({ chat }) => chat.archived);

  function chatRow(projectId: string, chat: ProjectChat) {
    const selected = projectId === activeProjectId && chat.id === activeChatId;
    if (renamingId === chat.id) {
      return (
        <TitleInput
          key={chat.id}
          title={chat.title}
          className="h-9 w-full px-2.5 text-[14px]"
          onDone={(title) => {
            setRenamingId(null);
            if (title) chatActions.onPatchChat(chat.id, { title, renamed: true });
          }}
        />
      );
    }
    return (
      <div key={chat.id} className={`group/chat flex h-9 items-center rounded-lg pr-1 hover:bg-hover has-[[aria-expanded=true]]:bg-hover ${selected ? "bg-hover" : ""}`}>
        <button
          type="button"
          aria-current={selected || undefined}
          title={chat.title}
          onClick={() => onSelectChat(projectId, chat.id)}
          className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-lg pr-1 pl-2.5 text-left text-[14px] text-ink"
        >
          <span className={`min-w-0 flex-1 truncate ${chat.unread ? "font-semibold" : ""}`}>{chat.title}</span>
          {chat.id === busyChatId ? (
            <span title={t("Đang xử lý", "Working")} className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-link" />
          ) : (
            chat.unread && <span title={t("Chưa đọc", "Unread")} className="h-2 w-2 shrink-0 rounded-full bg-link" />
          )}
        </button>
        <ChatMenu
          chat={chat}
          projectId={projectId}
          projects={projects}
          actions={chatActions}
          busy={chat.id === busyChatId}
          onRename={() => setRenamingId(chat.id)}
          align="right"
          triggerClassName="opacity-0 group-hover/chat:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100"
        />
      </div>
    );
  }

  return (
    <aside style={{ width }} className="relative flex h-full shrink-0 flex-col border-r border-line bg-rail select-none">
      <SidebarResizer width={width} onResize={onResize} />
      <nav className="space-y-0.5 px-2 pt-2">
        <NavButton icon={Plus} label={t("Phiên mới", "New session")} shortcut="Ctrl+N" onClick={onNewChat} />
        {query === null ? (
          <NavButton icon={Search} label={t("Tìm kiếm", "Search")} shortcut="Ctrl+K" onClick={() => setQuery("")} />
        ) : (
          <div className="flex h-9 items-center gap-3 rounded-lg border border-line bg-canvas px-2.5 focus-within:border-link">
            <Search className="h-[17px] w-[17px] shrink-0 text-muted" strokeWidth={1.75} />
            <input
              id="sidebar-search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setQuery(null);
              }}
              placeholder={t("Tìm phiên, dự án", "Search sessions and projects")}
              aria-label={t("Tìm phiên, dự án", "Search sessions and projects")}
              className="min-w-0 flex-1 bg-transparent text-[14px] placeholder-faint outline-none"
            />
            <button type="button" aria-label={t("Đóng tìm kiếm", "Close search")} onClick={() => setQuery(null)} className="rounded p-0.5 text-muted hover:text-ink">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <div className="group/nav relative flex items-center rounded-lg hover:bg-hover">
          <Menu
            label={t("Dự án", "Projects")}
            trigger={
              <>
                <Folders className={NAV_ICON} strokeWidth={1.75} />
                <span className="truncate">{t("Dự án", "Projects")}</span>
              </>
            }
            triggerClassName={ROW}
            side="bottom"
            className="min-w-0 flex-1"
            popoverClassName="w-full min-w-0!"
          >
            {(close) =>
              projects.map((p) => (
                <MenuItem
                  key={p.id}
                  label={p.name}
                  checked={p.id === activeProjectId}
                  onClick={() => {
                    close();
                    if (p.id !== activeProjectId) onSelectChat(p.id, firstChat(p).id);
                  }}
                />
              ))
            }
          </Menu>
          <button
            type="button"
            aria-label={t("Tạo dự án", "Create project")}
            onClick={onNewProject}
            className="peer absolute right-1 flex h-7 w-7 items-center justify-center rounded-md text-ink opacity-0 group-hover/nav:opacity-100 hover:bg-active focus-visible:opacity-100"
          >
            <Plus className="h-4 w-4" />
          </button>
          <span
            role="tooltip"
            className="pointer-events-none absolute right-0 bottom-full z-50 mb-1 rounded-md bg-ink px-2 py-1 text-[12.5px] whitespace-nowrap text-white opacity-0 transition-opacity peer-hover:opacity-100 peer-focus-visible:opacity-100"
          >
            {t("Tạo dự án", "Create project")}
          </span>
        </div>
        <Menu
          label={t("Thêm", "More")}
          trigger={
            <>
              <Ellipsis className={NAV_ICON} strokeWidth={1.75} />
              <span className="truncate">{t("Thêm", "More")}</span>
            </>
          }
          triggerClassName={ROW}
          side="bottom"
          popoverClassName="w-full min-w-0!"
        >
          {(close) => (
            <>
              <MenuItem icon={Upload} label={t("Nhập .esproj", "Import .esproj")} onClick={() => { close(); onImport(); }} />
              <MenuItem icon={Download} label={t("Xuất .esproj", "Export .esproj")} onClick={() => { close(); onExport(); }} />
            </>
          )}
        </Menu>
      </nav>

      <div className="mt-4 flex-1 space-y-3 overflow-y-auto px-2 pb-3">
        {needle && visibleProjects.length === 0 && (
          <p className="px-2.5 text-[13px] text-faint">{t("Không tìm thấy phiên nào.", "No sessions found.")}</p>
        )}
        {pinned.length > 0 && (
          <section>
            <h2 className="flex h-8 items-center px-2.5 text-[12.5px] text-faint">{t("Đã ghim", "Pinned")}</h2>
            {pinned.map(({ project, chat }) => chatRow(project.id, chat))}
          </section>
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
                    title={t("Xóa dự án", "Delete project")}
                    aria-label={t(`Xóa dự án ${prj.name}`, `Delete project ${prj.name}`)}
                    className="rounded p-0.5 opacity-0 group-hover:opacity-100 hover:text-danger focus-visible:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              {open &&
                prj.chats.filter((chat) => !chat.pinned && !chat.archived).map((chat) => chatRow(prj.id, chat))}
            </section>
          );
        })}
        {archived.length > 0 && (
          <section>
            <button
              type="button"
              aria-expanded={archiveOpen || Boolean(needle)}
              onClick={() => setArchiveOpen((v) => !v)}
              className="flex h-8 items-center gap-1.5 px-2.5 text-[12.5px] text-faint hover:text-ink"
            >
              {t("Đã lưu trữ", "Archived")} · {archived.length}
              <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${archiveOpen || needle ? "" : "-rotate-90"}`} />
            </button>
            {(archiveOpen || needle) && archived.map(({ project, chat }) => chatRow(project.id, chat))}
          </section>
        )}
      </div>

      <div className="flex items-center gap-1 border-t border-line p-2">
        <AccountMenu {...account} />
        <button
          type="button"
          onClick={onRefreshEngine}
          title={`Local Engine: ${engine.online ? t("đang chạy", "running") : t("chưa kết nối", "not connected")}`}
          aria-label={t("Kiểm tra Local Engine", "Check the Local Engine")}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-hover"
        >
          <span className={`h-3.5 w-3.5 rounded-full border-2 ${engine.online ? "border-emerald-600" : "border-[#cfcfca]"}`} />
        </button>
      </div>
    </aside>
  );
}
