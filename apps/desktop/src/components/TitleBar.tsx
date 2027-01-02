import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Download,
  FolderPlus,
  List,
  Menu as MenuIcon,
  Minus,
  PanelLeft,
  PanelRight,
  Plus,
  Square,
  Upload,
  X,
} from "lucide-react";
import { t } from "../i18n";
import type { ProjectChat, StudioProject } from "../types";
import { ChatMenu, TitleInput, type ChatActions } from "./ChatMenu";
import { Menu, MenuDivider, MenuItem } from "./Menu";

const IS_TAURI = "__TAURI_INTERNALS__" in window;
const ICON_BUTTON =
  "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-hover hover:text-ink disabled:opacity-35 disabled:hover:bg-transparent";

async function appWindow() {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  return getCurrentWindow();
}

/** The native frame is turned off in tauri.conf.json, so the app draws its own controls. */
function WindowControls() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const sync = () => {
      appWindow().then((w) => w.isMaximized()).then(setMaximized).catch(() => {});
    };
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  const button = "flex h-full w-11 items-center justify-center text-ink hover:bg-hover";
  return (
    <div className="flex h-full shrink-0">
      <button type="button" aria-label={t("Thu nhỏ", "Minimize")} className={button} onClick={() => appWindow().then((w) => w.minimize())}>
        <Minus className="h-4 w-4" strokeWidth={1.5} />
      </button>
      <button
        type="button"
        aria-label={maximized ? t("Khôi phục", "Restore") : t("Phóng to", "Maximize")}
        className={button}
        onClick={() => appWindow().then((w) => w.toggleMaximize())}
      >
        {maximized ? <Copy className="h-3.5 w-3.5 -scale-x-100" strokeWidth={1.5} /> : <Square className="h-3 w-3" strokeWidth={1.75} />}
      </button>
      <button
        type="button"
        aria-label={t("Đóng", "Close")}
        className="flex h-full w-11 items-center justify-center text-ink hover:bg-[#c42b1c] hover:text-white"
        onClick={() => appWindow().then((w) => w.close())}
      >
        <X className="h-4 w-4" strokeWidth={1.5} />
      </button>
    </div>
  );
}

interface TitleBarProps {
  chat: ProjectChat;
  projectId: string;
  projects: StudioProject[];
  chatActions: ChatActions;
  busyChatId: string | null;
  /** Null while the sidebar is closed. */
  sidebarWidth: number | null;
  studioOpen: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  onToggleSidebar: () => void;
  onSetStudioOpen: (open: boolean) => void;
  onBack: () => void;
  onForward: () => void;
  onNewChat: () => void;
  onNewProject: () => void;
  onImport: () => void;
  onExport: () => void;
}

export function TitleBar({
  chat,
  projectId,
  projects,
  chatActions,
  busyChatId,
  sidebarWidth,
  studioOpen,
  canGoBack,
  canGoForward,
  onToggleSidebar,
  onSetStudioOpen,
  onBack,
  onForward,
  onNewChat,
  onNewProject,
  onImport,
  onExport,
}: TitleBarProps) {
  /** The chat being renamed, so that switching chats ends it. */
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const questions = chat.messages.filter((m) => m.role === "user");
  const shareHint = t("Xuất file .esproj để gửi cho người khác", "Export an .esproj file to send to someone");
  return (
    <header data-tauri-drag-region className="flex h-11 shrink-0 items-center select-none">
      <div
        data-tauri-drag-region
        style={{ width: sidebarWidth ?? undefined }}
        className={`flex h-full shrink-0 items-center gap-0.5 px-2 ${sidebarWidth !== null ? "border-r border-line bg-rail" : ""}`}
      >
        <Menu label="Menu" trigger={<MenuIcon className="h-4 w-4" />} triggerClassName={ICON_BUTTON} side="bottom">
          {(close) => (
            <>
              <MenuItem icon={Plus} label={t("Phiên mới", "New session")} trailing="Ctrl+N" onClick={() => { close(); onNewChat(); }} />
              <MenuItem icon={FolderPlus} label={t("Dự án mới", "New project")} onClick={() => { close(); onNewProject(); }} />
              <MenuDivider />
              <MenuItem icon={Upload} label={t("Nhập .esproj", "Import .esproj")} onClick={() => { close(); onImport(); }} />
              <MenuItem icon={Download} label={t("Xuất .esproj", "Export .esproj")} onClick={() => { close(); onExport(); }} />
            </>
          )}
        </Menu>
        <button type="button" data-tip={t("Ẩn/hiện thanh bên", "Toggle sidebar")} aria-label={t("Ẩn/hiện thanh bên", "Toggle sidebar")} aria-pressed={sidebarWidth !== null} onClick={onToggleSidebar} className={ICON_BUTTON}>
          <PanelLeft className="h-4 w-4" />
        </button>
        <button type="button" data-tip={t("Phiên trước", "Previous session")} aria-label={t("Phiên trước", "Previous session")} disabled={!canGoBack} onClick={onBack} className={`${ICON_BUTTON} max-[480px]:hidden`}>
          <ArrowLeft className="h-4 w-4" />
        </button>
        <button type="button" data-tip={t("Phiên sau", "Next session")} aria-label={t("Phiên sau", "Next session")} disabled={!canGoForward} onClick={onForward} className={`${ICON_BUTTON} max-[480px]:hidden`}>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      <div data-tauri-drag-region className="flex h-full min-w-0 flex-1 items-center gap-0.5 overflow-hidden px-2 max-[480px]:px-1">
        {renamingId === chat.id ? (
          <TitleInput
            key={chat.id}
            title={chat.title}
            className="h-8 w-full max-w-[360px] px-2 text-[14px]"
            onDone={(title) => {
              setRenamingId(null);
              if (title) chatActions.onPatchChat(chat.id, { title, renamed: true });
            }}
          />
        ) : (
          <button
            type="button"
            data-tip={t("Đổi tên", "Rename")}
            onClick={() => setRenamingId(chat.id)}
            className="h-8 min-w-0 truncate rounded-lg px-2 text-[14px] text-ink hover:bg-hover"
          >
            {chat.title}
          </button>
        )}
        <ChatMenu
          key={`menu-${chat.id}`}
          chat={chat}
          projectId={projectId}
          projects={projects}
          actions={chatActions}
          busy={chat.id === busyChatId}
          onRename={() => setRenamingId(chat.id)}
          triggerClassName="h-8! w-8! rounded-lg! text-ink!"
        />
      </div>

      <button type="button" data-tip={shareHint} onClick={onExport} className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[13.5px] text-ink hover:bg-hover max-[480px]:hidden">
        <Upload className="h-4 w-4" />
        {t("Chia sẻ", "Share")}
      </button>
      {questions.length > 0 && (
        <Menu label={t("Mục lục phiên", "Session contents")} trigger={<List className="h-4 w-4" />} triggerClassName={ICON_BUTTON} side="bottom" align="right" popoverClassName="w-[300px]">
          {(close) =>
            questions.map((m) => (
              <MenuItem
                key={m.id}
                label={m.content}
                onClick={() => {
                  close();
                  document.getElementById(m.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
              />
            ))
          }
        </Menu>
      )}

      <button
        type="button"
        data-tip={t("Ẩn/hiện Studio", "Toggle Studio")}
        aria-label={t("Ẩn/hiện Studio", "Toggle Studio")}
        aria-pressed={studioOpen}
        onClick={() => onSetStudioOpen(!studioOpen)}
        className={`${ICON_BUTTON} mr-1.5`}
      >
        <PanelRight className="h-4 w-4" />
      </button>
      {IS_TAURI && <WindowControls />}
    </header>
  );
}
