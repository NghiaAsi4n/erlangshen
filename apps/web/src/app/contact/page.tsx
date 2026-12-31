"use client";

import { useState } from "react";
import { EditorialHeader } from "@/components/EditorialHeader";
import { api } from "@/lib/api";
import { useLang } from "@/lib/i18n";

export default function ContactPage() {
  const { t } = useLang();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus(null);
    setError(null);
    setSending(true);
    try {
      await api.submitContact({ name, email, subject, message, source: "contact" });
      setStatus(t("Đã gửi tin nhắn thành công. Chúng tôi sẽ phản hồi sớm nhất.", "Message sent. We will reply shortly."));
      setName("");
      setEmail("");
      setSubject("");
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Không thể gửi tin nhắn.", "Could not send message."));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-6 pb-24 pt-28">
      <EditorialHeader
        eyebrow={t("LIÊN HỆ // KÊNH TRỰC TIẾP", "CONTACT // DIRECT CHANNEL")}
        title={t("Liên hệ chúng tôi", "Contact Us")}
        description={t(
          "Hợp tác sản xuất, cấp phép phòng dựng Ultra nhiều máy trạm, báo chí hoặc phản hồi kỹ thuật trực tiếp.",
          "Production partnerships, Ultra multi-workstation studio licensing, press, or direct engineering inquiries.",
        )}
        meta="RESPONSE < 24H"
      />

      <div className="mt-12 grid gap-10 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <div className="relative aspect-[4/5] overflow-hidden border border-white/20 bg-neutral-950">
            <img
              src="/cinema/hallway.jpg"
              alt="Editorial corridor"
              className="h-full w-full object-cover grayscale contrast-[1.35] brightness-90"
            />
            <div aria-hidden="true" className="cinema-still-grain pointer-events-none absolute inset-0" />
            <div aria-hidden="true" className="cinema-scanlines pointer-events-none absolute inset-0 opacity-35" />
          </div>

          <div className="grid grid-cols-2 gap-4 font-mono-tech text-[11px]">
            <div className="border border-white/15 bg-[#050505] p-4">
              <div className="uppercase text-white/45">Email</div>
              <div className="mt-1 text-white">support@erlangshen.app</div>
            </div>
            <div className="border border-white/15 bg-[#050505] p-4">
              <div className="uppercase text-white/45">{t("Kiến trúc", "Architecture")}</div>
              <div className="mt-1 text-[#10b981]">Local-First v0.1.0</div>
            </div>
          </div>
        </div>

        <form onSubmit={onSubmit} className="space-y-5 border border-white/25 bg-[#050505] p-8 lg:col-span-7">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block font-mono-tech text-[10px] uppercase tracking-wider text-white/55">
                {t("Họ và tên", "Full Name")}
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("Nguyễn Minh", "Minh Nguyen")}
                className="w-full border border-white/20 bg-black px-3.5 py-3 text-sm text-white outline-none focus:border-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block font-mono-tech text-[10px] uppercase tracking-wider text-white/55">
                Email
              </label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="director@studio.vn"
                className="w-full border border-white/20 bg-black px-3.5 py-3 text-sm text-white outline-none focus:border-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block font-mono-tech text-[10px] uppercase tracking-wider text-white/55">
              {t("Chủ đề", "Subject")}
            </label>
            <input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={t("Hợp tác studio / Yêu cầu bản quyền Ultra", "Studio partnership / Ultra team license")}
              className="w-full border border-white/20 bg-black px-3.5 py-3 text-sm text-white outline-none focus:border-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block font-mono-tech text-[10px] uppercase tracking-wider text-white/55">
              {t("Nội dung tin nhắn", "Message")}
            </label>
            <textarea
              required
              rows={7}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t("Chia sẻ nhu cầu dựng phim hoặc câu hỏi của bạn...", "Tell us about your studio workflow or inquiry...")}
              className="w-full border border-white/20 bg-black px-3.5 py-3 text-sm text-white outline-none focus:border-white"
            />
          </div>

          {status && (
            <p className="border border-[#10b981]/40 bg-[#10b981]/10 p-3 font-mono-tech text-xs text-[#10b981]">
              {status}
            </p>
          )}
          {error && (
            <p className="border border-red-400/35 bg-red-500/10 p-3 font-mono-tech text-xs text-red-200">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={sending}
            className="w-full border border-white bg-white py-3.5 font-eurostile text-xs font-bold uppercase tracking-[0.22em] text-black hover:bg-neutral-200 disabled:opacity-40"
          >
            {sending ? t("Đang gửi...", "Sending...") : t("Gửi tin nhắn", "Send Message")}
          </button>
        </form>
      </div>
    </div>
  );
}
