import { useEffect, useRef } from "react";
import { t } from "../i18n";

interface ConfirmDialogProps {
  title: string;
  message: string;
  onConfirm: () => void;
  onClose: () => void;
}

/** Asks before something is deleted for good. Escape or a click outside the box cancels. */
export function ConfirmDialog({ title, message, onConfirm, onClose }: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!ref.current!.open) ref.current!.showModal();
    deleteRef.current!.focus(); // so that Enter deletes
  }, []);
  const button = "rounded-lg px-3.5 py-1.5 text-[14px]";
  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-message"
      onClose={onClose}
      onPointerDown={(e) => {
        if (e.target === ref.current) ref.current.close();
      }}
      className="m-auto w-[400px] max-w-[calc(100vw-32px)] rounded-2xl bg-canvas text-ink shadow-[0_16px_48px_rgba(0,0,0,0.18)] backdrop:bg-black/40"
    >
      <div className="p-6">
        <h2 id="confirm-title" className="text-[15px] font-semibold">{title}</h2>
        <p id="confirm-message" className="mt-1 text-[14px] leading-normal break-words text-muted">{message}</p>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={() => ref.current!.close()} className={`${button} bg-hover hover:bg-active`}>
            {t("Huỷ", "Cancel")}
          </button>
          <button
            ref={deleteRef}
            type="button"
            onClick={() => {
              ref.current!.close();
              onConfirm();
            }}
            className={`${button} border border-danger bg-danger/10 text-danger outline-none! hover:bg-danger/20 focus-visible:ring-3 focus-visible:ring-danger/15`}
          >
            {t("Xoá", "Delete")}
          </button>
        </div>
      </div>
    </dialog>
  );
}
