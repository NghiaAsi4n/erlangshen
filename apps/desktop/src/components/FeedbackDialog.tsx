import { useState } from "react";
import { t } from "../i18n";
import { Dialog } from "./Dialog";

export type FeedbackCategory = "bug" | "feature" | "general";

interface FeedbackDialogProps {
  /** Resolves with the ticket number, or rejects with the reason it was not accepted. */
  onSend: (category: FeedbackCategory, message: string) => Promise<string>;
  onClose: () => void;
}

export function FeedbackDialog({ onSend, onClose }: FeedbackDialogProps) {
  const [category, setCategory] = useState<FeedbackCategory>("bug");
  const [message, setMessage] = useState("");
  const [state, setState] = useState<{ step: "editing" | "sending" } | { step: "sent" | "failed"; text: string }>({ step: "editing" });
  const categories: Array<[FeedbackCategory, string]> = [
    ["bug", t("Báo lỗi", "Bug")],
    ["feature", t("Đề xuất", "Idea")],
    ["general", t("Khác", "Other")],
  ];

  async function send() {
    setState({ step: "sending" });
    try {
      setState({ step: "sent", text: await onSend(category, message.trim()) });
    } catch (err) {
      setState({ step: "failed", text: (err as Error).message });
    }
  }

  return (
    <Dialog title={t("Gửi góp ý", "Send feedback")} onClose={onClose}>
      {state.step === "sent" ? (
        <p role="status" className="text-[13.5px]">
          {t("Đã gửi. Cảm ơn bạn! Mã góp ý:", "Sent, thank you! Ticket:")} <span className="font-mono text-[12.5px]">{state.text}</span>
        </p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <div className="flex gap-1.5">
            {categories.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={value === category}
                onClick={() => setCategory(value)}
                className={`rounded-lg px-3 py-1.5 text-[13px] ${value === category ? "bg-active" : "hover:bg-hover"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <textarea
            required
            minLength={5}
            maxLength={4000}
            rows={6}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={t("Chuyện gì đã xảy ra, hoặc bạn muốn có thêm gì?", "What happened, or what would you like to see?")}
            aria-label={t("Nội dung góp ý", "Feedback")}
            className="mt-3 w-full resize-none rounded-xl border border-line p-3 text-[13.5px] leading-relaxed placeholder-faint outline-none focus:border-[#c4c4bf]"
          />
          {state.step === "failed" && <p role="alert" className="mt-2 text-[12.5px] text-danger">{state.text}</p>}
          <div className="mt-3 flex justify-end">
            <button
              type="submit"
              disabled={state.step === "sending" || message.trim().length < 5}
              className="rounded-lg bg-ink px-4 py-2 text-[13px] font-medium text-canvas hover:bg-ink/85 disabled:bg-active disabled:text-faint"
            >
              {state.step === "sending" ? t("Đang gửi...", "Sending...") : t("Gửi", "Send")}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
