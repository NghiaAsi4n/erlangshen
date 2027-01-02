import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { t } from "../i18n";

/** A modal box. The browser's own dialog element keeps the focus inside and closes on Escape. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current!.open) ref.current!.showModal();
    // showModal() focuses the close button, but a form should be ready to type in
    ref.current!.querySelector("textarea")?.focus();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onPointerDown={(e) => {
        if (e.target === ref.current) ref.current.close(); // outside the box
      }}
      className="m-auto max-h-[85vh] w-[480px] rounded-2xl border border-line bg-canvas text-ink shadow-[0_16px_48px_rgba(0,0,0,0.18)] backdrop:bg-black/25"
    >
      <div className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[16px] font-semibold">{title}</h2>
          <button type="button" aria-label={t("Đóng", "Close")} onClick={() => ref.current!.close()} className="rounded-lg p-1.5 text-muted hover:bg-hover hover:text-ink">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
