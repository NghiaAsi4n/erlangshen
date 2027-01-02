import { useRef } from "react";
import { Ellipsis } from "lucide-react";
import { t } from "../i18n";
import type { ProjectChat, StudioProject } from "../types";
import { Menu, MenuDivider, MenuItem, MenuSub } from "./Menu";

export interface ChatActions {
  onPatchChat: (chatId: string, patch: Partial<Pick<ProjectChat, "title" | "renamed" | "pinned" | "unread">>) => void;
  onArchiveChat: (chatId: string, archived: boolean) => void;
  onMoveChat: (chatId: string, projectId: string) => void;
  onDeleteChat: (chatId: string) => void;
}

interface ChatMenuProps {
  chat: ProjectChat;
  projectId: string;
  projects: StudioProject[];
  actions: ChatActions;
  /** The working chat can't be removed: its answer would be lost. */
  busy: boolean;
  onRename: () => void;
  triggerClassName?: string;
  align?: "left" | "right";
}

/** The "..." button of a session. Its letter shortcuts work while the menu is open. */
export function ChatMenu({ chat, projectId, projects, actions, busy, onRename, triggerClassName = "", align = "left" }: ChatMenuProps) {
  const others = projects.filter((p) => p.id !== projectId);
  return (
    <Menu
      label={t(`Tuỳ chọn khác cho ${chat.title}`, `More options for ${chat.title}`)}
      trigger={<Ellipsis className="h-4 w-4" />}
      triggerClassName={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-active hover:text-ink ${triggerClassName}`}
      side="bottom"
      align={align}
      floating
      hasSubmenus
    >
      {(close) => {
        const run = (action: () => void) => () => {
          close();
          action();
        };
        return (
          <>
            {!chat.archived && (
              <MenuItem
                label={chat.pinned ? t("Bỏ ghim", "Unpin") : t("Ghim", "Pin")}
                shortcut="P"
                onClick={run(() => actions.onPatchChat(chat.id, { pinned: !chat.pinned }))}
              />
            )}
            <MenuItem
              label={chat.unread ? t("Đánh dấu đã đọc", "Mark as read") : t("Đánh dấu chưa đọc", "Mark as unread")}
              shortcut="U"
              onClick={run(() => actions.onPatchChat(chat.id, { unread: !chat.unread }))}
            />
            <MenuItem label={t("Đổi tên", "Rename")} shortcut="R" onClick={run(onRename)} />
            {others.length > 0 && (
              <>
                <MenuDivider />
                <MenuSub label={t("Chuyển sang dự án", "Move to project")}>
                  {others.map((p) => (
                    <MenuItem key={p.id} label={p.name} onClick={run(() => actions.onMoveChat(chat.id, p.id))} />
                  ))}
                </MenuSub>
              </>
            )}
            {!busy && (
              <>
                <MenuDivider />
                <MenuItem
                  label={chat.archived ? t("Bỏ lưu trữ", "Unarchive") : t("Lưu trữ", "Archive")}
                  shortcut="A"
                  onClick={run(() => actions.onArchiveChat(chat.id, !chat.archived))}
                />
                <MenuItem label={t("Xoá", "Delete")} shortcut="Backspace" danger onClick={run(() => actions.onDeleteChat(chat.id))} />
              </>
            )}
          </>
        );
      }}
    </Menu>
  );
}

/** Takes the place of a title while it is renamed. Enter or leaving the box saves, Escape does not. */
export function TitleInput({ title, className, onDone }: { title: string; className: string; onDone: (title: string | null) => void }) {
  const done = useRef(false);
  function finish(value: string | null) {
    if (done.current) return; // closing the box also takes the focus away from it
    done.current = true;
    const next = value?.trim();
    onDone(next && next !== title ? next : null);
  }
  return (
    <input
      autoFocus
      defaultValue={title}
      maxLength={80}
      aria-label={t("Tên phiên", "Session name")}
      onFocus={(e) => e.target.select()}
      onBlur={(e) => finish(e.target.value)}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return; // Enter may still belong to a Vietnamese input method
        if (e.key === "Enter") finish(e.currentTarget.value);
        if (e.key === "Escape") finish(null);
      }}
      className={`min-w-0 rounded-md border border-link bg-canvas text-ink outline-none select-text ${className}`}
    />
  );
}
