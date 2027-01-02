import { useEffect, useRef, useState } from "react";
import { Bell, Blocks, CreditCard, Gauge, Heart, Monitor, Palette, Search, ShieldCheck, Sparkles, User, X, type LucideIcon } from "lucide-react";
import { t } from "../../i18n";
import { AccountPage, BillingPage, UsagePage, type AccountProps } from "./account";
import { AppearancePage, AssistantPage, CapabilitiesPage, DesktopPage, NotificationsPage, PrivacyPage, WellbeingPage, type PageProps } from "./pages";

export type SettingsPage = "account" | "billing" | "usage" | "appearance" | "assistant" | "capabilities" | "notifications" | "privacy" | "wellbeing" | "desktop";

type Props = AccountProps & PageProps & { page: SettingsPage; onChangePage: (page: SettingsPage) => void; onClose: () => void };

export function SettingsDialog(props: Props) {
  const { page, onChangePage, onClose } = props;
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    if (!ref.current!.open) ref.current!.showModal();
  }, []);

  // Each page with the words a search finds it by, in groups as the sidebar shows them
  const groups: Array<Array<[SettingsPage, LucideIcon, string, string]>> = [
    [
      ["account", User, t("Tài khoản", "Account"), "profile name session device hồ sơ tên thiết bị đăng xuất log out"],
      ["billing", CreditCard, t("Thanh toán", "Billing"), "plan invoice gói hoá đơn đơn"],
      ["usage", Gauge, t("Mức sử dụng", "Usage"), "credit quota lịch sử history"],
    ],
    [
      ["appearance", Palette, t("Giao diện", "Appearance"), "theme dark font zoom motion language tối sáng phông ngôn ngữ thời tiết weather"],
      ["assistant", Sparkles, t("Erlang Shen của bạn", "Your Erlang Shen"), "instructions prompt chỉ dẫn"],
      ["capabilities", Blocks, t("Khả năng", "Capabilities"), "engine ffmpeg whisper model mô hình"],
      ["notifications", Bell, t("Thông báo", "Notifications"), "sound flash âm thanh"],
      ["privacy", ShieldCheck, t("Quyền riêng tư", "Privacy"), "export data dữ liệu góp ý feedback"],
      ["wellbeing", Heart, t("Sức khoẻ", "Wellbeing"), "break quiet nghỉ yên tĩnh"],
    ],
    [["desktop", Monitor, t("Ứng dụng máy tính", "Desktop app"), "version update shortcut phiên bản cập nhật phím tắt thư mục folder"]],
  ];
  const needle = query.trim().toLowerCase();
  const shown = groups
    .map((group) => group.filter(([, , label, words]) => !needle || `${label} ${words}`.toLowerCase().includes(needle)))
    .filter((group) => group.length);
  const Page = {
    account: AccountPage,
    billing: BillingPage,
    usage: UsagePage,
    appearance: AppearancePage,
    assistant: AssistantPage,
    capabilities: CapabilitiesPage,
    notifications: NotificationsPage,
    privacy: PrivacyPage,
    wellbeing: WellbeingPage,
    desktop: DesktopPage,
  }[page];

  return (
    <dialog
      ref={ref}
      aria-label={t("Cài đặt", "Settings")}
      onClose={onClose}
      onPointerDown={(e) => {
        if (e.target === ref.current) ref.current.close(); // outside the box
      }}
      className="m-auto h-[min(760px,88vh)] w-[min(1000px,92vw)] overflow-hidden rounded-2xl border border-line bg-canvas text-ink shadow-[0_16px_48px_rgba(0,0,0,0.18)] backdrop:bg-black/40"
    >
      <div className="flex h-full flex-col">
        <div className="flex shrink-0 items-center justify-between border-b border-line px-5 py-3">
          <h2 className="text-[16px] font-semibold">{t("Cài đặt", "Settings")}</h2>
          <button type="button" aria-label={t("Đóng", "Close")} onClick={() => ref.current!.close()} className="rounded-lg p-1.5 text-muted hover:bg-hover hover:text-ink">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1">
          <nav aria-label={t("Mục cài đặt", "Settings pages")} className="w-56 shrink-0 overflow-y-auto border-r border-line p-3">
            <label className="mb-3 flex items-center gap-2 rounded-lg bg-hover px-2.5">
              <Search className="h-3.5 w-3.5 shrink-0 text-faint" />
              <input
                aria-label={t("Tìm cài đặt", "Search settings")}
                placeholder={t("Tìm kiếm", "Search")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full min-w-0 bg-transparent py-1.5 text-[13px] placeholder-faint outline-none"
              />
            </label>
            {shown.map((group) => (
              <div key={group[0][0]} className="mb-2 border-b border-line pb-2 last:border-b-0">
                {group.map(([id, Icon, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-current={id === page ? "page" : undefined}
                    onClick={() => onChangePage(id)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13.5px] ${id === page ? "bg-active" : "hover:bg-hover"}`}
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>
            ))}
          </nav>
          <div key={page} className="min-w-0 flex-1 overflow-y-auto px-6 py-5">
            <Page {...props} />
          </div>
        </div>
      </div>
    </dialog>
  );
}
