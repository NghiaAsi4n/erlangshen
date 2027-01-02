import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Download,
  FolderPlus,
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
    <div className="flex h-full">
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
  title: string;
  sidebarOpen: boolean;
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
  title,
  sidebarOpen,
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
  return (
    <header data-tauri-drag-region className="flex h-11 shrink-0 items-center select-none">
      <div
        data-tauri-drag-region
        className={`flex h-full shrink-0 items-center gap-0.5 px-2 ${sidebarOpen ? "w-[248px] border-r border-line bg-rail" : ""}`}
      >
        <Menu label="Menu" trigger={<MenuIcon className="h-4 w-4" />} triggerClassName={ICON_BUTTON} side="bottom">
          {(close) => (
            <>
              <MenuItem icon={Plus} label={t("Phiên mới", "New session")} onClick={() => { close(); onNewChat(); }} />
              <MenuItem icon={FolderPlus} label={t("Dự án mới", "New project")} onClick={() => { close(); onNewProject(); }} />
              <MenuDivider />
              <MenuItem icon={Upload} label={t("Nhập .esproj", "Import .esproj")} onClick={() => { close(); onImport(); }} />
              <MenuItem icon={Download} label={t("Xuất .esproj", "Export .esproj")} onClick={() => { close(); onExport(); }} />
            </>
          )}
        </Menu>
        <button type="button" title={t("Ẩn/hiện thanh bên", "Toggle sidebar")} aria-label={t("Ẩn/hiện thanh bên", "Toggle sidebar")} aria-pressed={sidebarOpen} onClick={onToggleSidebar} className={ICON_BUTTON}>
          <PanelLeft className="h-4 w-4" />
        </button>
        <button type="button" title={t("Phiên trước", "Previous session")} aria-label={t("Phiên trước", "Previous session")} disabled={!canGoBack} onClick={onBack} className={ICON_BUTTON}>
          <ArrowLeft className="h-4 w-4" />
        </button>
        <button type="button" title={t("Phiên sau", "Next session")} aria-label={t("Phiên sau", "Next session")} disabled={!canGoForward} onClick={onForward} className={ICON_BUTTON}>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      <span data-tauri-drag-region className="min-w-0 flex-1 truncate px-4 text-[13.5px] text-muted">
        {title}
      </span>

      <button
        type="button"
        title={t("Ẩn/hiện Studio", "Toggle Studio")}
        aria-label={t("Ẩn/hiện Studio", "Toggle Studio")}
        aria-pressed={studioOpen}
        onClick={() => onSetStudioOpen(!studioOpen)}
        className={`${ICON_BUTTON} mx-1.5`}
      >
        <PanelRight className="h-4 w-4" />
      </button>
      {IS_TAURI && <WindowControls />}
    </header>
  );
}
