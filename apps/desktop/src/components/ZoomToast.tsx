import { Search } from "lucide-react";
import { t } from "../i18n";

export function ZoomToast({ percent, onReset }: { percent: number; onReset: () => void }) {
  return (
    <div
      role="status"
      aria-label={t(`Thu phóng ${percent}%`, `Zoom ${percent}%`)}
      className="fixed right-4 bottom-4 z-50 flex items-center gap-2.5 rounded-xl border border-line bg-canvas py-1.5 pr-1.5 pl-3 text-[13.5px] text-ink shadow-[0_8px_28px_rgba(0,0,0,0.12)]"
    >
      <Search className="h-4 w-4 shrink-0 text-muted" />
      <span className="min-w-[38px] tabular-nums">{percent}%</span>
      <button type="button" onClick={onReset} className="rounded-lg bg-hover px-2.5 py-1 hover:bg-active">
        {t("Đặt lại", "Reset")}
      </button>
    </div>
  );
}
