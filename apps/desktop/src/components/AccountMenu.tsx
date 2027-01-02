import {
  ChevronDown,
  CircleArrowUp,
  CircleHelp,
  Gauge,
  Globe,
  LogIn,
  LogOut,
  MessageCircle,
  MonitorSmartphone,
  Settings,
} from "lucide-react";
import type { LangCode } from "@erlangshen/contracts";
import { getLang, t } from "../i18n";
import { quotaUsage, type Quota } from "../studio";
import { Menu, MenuDivider, MenuItem, MenuSub } from "./Menu";

export interface AccountMenuProps {
  userLabel: string | null;
  userEmail: string | null;
  userPlan: string | null;
  quota: Quota | null;
  authStatus: string | null;
  onChangeLang: (lang: LangCode) => void;
  /** Without a page, the one shown last. */
  onOpenSettings: (page?: "usage") => void;
  onOpenFeedback: () => void;
  /** Opens a page of the website in the browser. */
  onOpenWeb: (path: string) => void;
  onDesktopLogin: () => void;
  onSignOut: () => void;
}

export function AccountMenu({
  userLabel,
  userEmail,
  userPlan,
  quota,
  authStatus,
  onChangeLang,
  onOpenSettings,
  onOpenFeedback,
  onOpenWeb,
  onDesktopLogin,
  onSignOut,
}: AccountMenuProps) {
  const usage = quota && quotaUsage(quota, new Date());
  return (
    <Menu
      label={t("Tài khoản", "Account")}
      className="min-w-0 flex-1"
      trigger={
        <>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink text-[10px] font-semibold text-canvas">
            {userLabel ? userLabel.slice(0, 2).toUpperCase() : <LogIn className="h-3 w-3" />}
          </span>
          <span className="min-w-0 flex-1 truncate">
            {userLabel ?? t("Chưa đăng nhập", "Not signed in")}
            {userPlan && <span className="text-[12.5px] text-faint capitalize"> · {userPlan}</span>}
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" />
        </>
      }
      triggerClassName="flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left text-[14px] text-ink hover:bg-hover"
      side="top"
      hasSubmenus
      tooltip={false}
      popoverClassName="w-[272px]"
    >
      {(close) => {
        const run = (action: () => void) => () => {
          close();
          action();
        };
        const web = (path: string) => run(() => onOpenWeb(path));
        return (
          <>
            <div className="truncate px-2.5 pt-1.5 pb-1 text-[14px]/5 text-faint">{userEmail ?? userLabel ?? t("Chưa đăng nhập", "Not signed in")}</div>
            {authStatus && <div role="status" className="px-2.5 pb-1 text-[12px] text-faint">{authStatus}</div>}
            <MenuItem icon={Settings} label={t("Cài đặt", "Settings")} trailing="Ctrl+," onClick={run(() => onOpenSettings())} />
            {usage && (
              <MenuItem
                icon={Gauge}
                label={t("Mức sử dụng", "Usage")}
                trailing={`${usage.percent}% · ${t("đặt lại", "resets")} ${usage.resets}`}
                onClick={run(() => onOpenSettings("usage"))}
              />
            )}
            <MenuSub icon={Globe} label={t("Ngôn ngữ", "Language")}>
              <MenuItem label="Tiếng Việt" checked={getLang() === "vi"} onClick={run(() => onChangeLang("vi"))} />
              <MenuItem label="English" checked={getLang() === "en"} onClick={run(() => onChangeLang("en"))} />
            </MenuSub>
            <MenuSub icon={CircleHelp} label={t("Trợ giúp", "Help")}>
              <MenuItem label={t("Trung tâm hỗ trợ", "Support center")} onClick={web("/support")} />
              <MenuItem label={t("Có gì mới", "What's new")} onClick={web("/updates")} />
              <MenuItem label={t("Điều khoản", "Terms")} onClick={web("/terms")} />
              <MenuItem label={t("Quyền riêng tư", "Privacy")} onClick={web("/privacy")} />
            </MenuSub>
            <MenuItem icon={MessageCircle} label={t("Gửi góp ý", "Send feedback")} onClick={run(onOpenFeedback)} />
            <MenuDivider />
            {userPlan !== "ultra" && <MenuItem icon={CircleArrowUp} label={t("Nâng cấp gói", "Upgrade plan")} onClick={web("/pricing")} />}
            <MenuItem icon={MonitorSmartphone} label={t("Tải ứng dụng", "Get apps")} onClick={web("/download")} />
            <MenuDivider />
            {userLabel ? (
              <MenuItem icon={LogOut} label={t("Đăng xuất", "Log out")} onClick={run(onSignOut)} />
            ) : (
              <MenuItem icon={LogIn} label={t("Đăng nhập bằng trình duyệt", "Log in with your browser")} onClick={onDesktopLogin} />
            )}
          </>
        );
      }}
    </Menu>
  );
}
