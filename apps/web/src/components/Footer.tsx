"use client";

import Link from "next/link";
import { useState } from "react";
import { Upload, X } from "lucide-react";
import type { FeedbackScope, FeedbackSeverity } from "@erlangshen/contracts";
import { ErlangLogoMark } from "@/components/ErlangLogoMark";
import { api } from "@/lib/api";
import { useLang } from "@/lib/i18n";

export function Footer() {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<"bug" | "feature" | "general">("bug");
  const [scope, setScope] = useState<FeedbackScope>("desktop");
  const [severity, setSeverity] = useState<FeedbackSeverity>("medium");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [attachmentDataUrl, setAttachmentDataUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setStatus(t("Ảnh đính kèm phải nhỏ hơn 2 MB.", "Image attachment must be smaller than 2 MB."));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setAttachmentName(file.name);
      setAttachmentDataUrl(typeof reader.result === "string" ? reader.result : null);
    };
    reader.readAsDataURL(file);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus(null);
    setSending(true);
    try {
      await api.submitFeedback({
        category,
        scope,
        severity,
        email: email.trim() || undefined,
        subject,
        message,
        attachment_name: attachmentName ?? undefined,
        attachment_data_url: attachmentDataUrl ?? undefined,
      });
      setStatus(t("Đã ghi nhận phản hồi thành công. Cảm ơn bạn!", "Feedback recorded. Thank you!"));
      setSubject("");
      setMessage("");
      setAttachmentName(null);
      setAttachmentDataUrl(null);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : t("Không thể gửi phản hồi.", "Could not submit feedback."));
    } finally {
      setSending(false);
    }
  }

  return (
    <footer className="border-t border-white/20 bg-black py-16 text-sm text-white/60">
      <div className="mx-auto grid max-w-7xl gap-10 px-6 md:grid-cols-6 md:px-12">
        <div className="space-y-4 md:col-span-2">
          <Link href="/" className="inline-flex items-center gap-2.5 text-white">
            <ErlangLogoMark className="h-5 w-auto text-[#EAE6DC]" />
            <span className="font-eurostile-extended text-base font-bold tracking-[0.24em]">
              ERLANG SHEN
            </span>
          </Link>
          <p className="max-w-xs text-xs leading-relaxed text-white/55">
            {t(
              "Từ thước phim tới câu chuyện, vận hành bằng AI. Dựng phim cục bộ, tách cảnh, viết kịch bản và lồng tiếng trên máy trạm của bạn.",
              "From video to story, powered by AI. Local-first ingestion, scene breakdown, scripting, and neural narration on your workstation.",
            )}
          </p>
          <div className="flex flex-wrap gap-3 pt-1 font-mono-tech text-[11px] uppercase text-white/45">
            <a href="https://x.com/" target="_blank" rel="noreferrer" className="hover:text-white">X</a>
            <a href="https://github.com/NghiaAsi4n/erlangshen" target="_blank" rel="noreferrer" className="hover:text-white">GitHub</a>
            <a href="https://youtube.com/" target="_blank" rel="noreferrer" className="hover:text-white">YouTube</a>
            <a href="https://discord.com/" target="_blank" rel="noreferrer" className="hover:text-white">Discord</a>
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="font-eurostile text-[11px] font-semibold uppercase tracking-[0.2em] text-white">
            {t("Sản phẩm", "Product")}
          </div>
          <ul className="space-y-2 text-xs">
            <li><Link href="/download" className="hover:text-white">{t("Tải xuống", "Download")}</Link></li>
            <li><Link href="/pricing" className="hover:text-white">{t("Bảng giá", "Pricing")}</Link></li>
            <li><Link href="/analyse" className="hover:text-white">{t("Phân tích", "Analyse")}</Link></li>
            <li><Link href="/project" className="hover:text-white">{t("Dự án mẫu", "Projects")}</Link></li>
            <li><Link href="/portal" className="hover:text-white">{t("Cổng Studio", "Portal")}</Link></li>
          </ul>
        </div>

        <div className="space-y-2.5">
          <div className="font-eurostile text-[11px] font-semibold uppercase tracking-[0.2em] text-white">
            {t("Công ty", "Company")}
          </div>
          <ul className="space-y-2 text-xs">
            <li><Link href="/about" className="hover:text-white">{t("Giới thiệu", "About")}</Link></li>
            <li><Link href="/brand" className="hover:text-white">{t("Thương hiệu", "Brand")}</Link></li>
            <li><Link href="/contact" className="hover:text-white">{t("Liên hệ", "Contact")}</Link></li>
          </ul>
        </div>

        <div className="space-y-2.5">
          <div className="font-eurostile text-[11px] font-semibold uppercase tracking-[0.2em] text-white">
            {t("Tài nguyên", "Resources")}
          </div>
          <ul className="space-y-2 text-xs">
            <li><Link href="/support" className="hover:text-white">{t("Hỗ trợ", "Support")}</Link></li>
            <li><Link href="/community" className="hover:text-white">{t("Cộng đồng", "Community")}</Link></li>
            <li><Link href="/developers" className="hover:text-white">{t("Nhà phát triển", "Developers")}</Link></li>
            <li>
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="text-white underline underline-offset-4 hover:text-white/80"
              >
                {t("Báo lỗi & Góp ý", "Feedback & Bugs")}
              </button>
            </li>
          </ul>
        </div>

        <div className="space-y-2.5">
          <div className="font-eurostile text-[11px] font-semibold uppercase tracking-[0.2em] text-white">
            {t("Chính sách & Cập nhật", "Policies & Updates")}
          </div>
          <ul className="space-y-2 text-xs">
            <li><Link href="/safety" className="hover:text-white">{t("An toàn AI", "Safety")}</Link></li>
            <li><Link href="/privacy" className="hover:text-white">{t("Bảo mật", "Privacy")}</Link></li>
            <li><Link href="/terms" className="hover:text-white">{t("Điều khoản", "Terms")}</Link></li>
            <li><Link href="/updates" className="hover:text-white">{t("Lịch sử cập nhật", "Changelog")}</Link></li>
            <li><Link href="/roadmap" className="hover:text-white">{t("Lộ trình", "Roadmap")}</Link></li>
          </ul>
        </div>
      </div>

      <div className="mx-auto mt-12 flex max-w-7xl flex-wrap items-center justify-between gap-4 border-t border-white/15 px-6 pt-6 font-mono-tech text-[11px] text-white/45 md:px-12">
        <span>
          {t(
            "Kiến trúc Desktop Local-First · v0.1.0 · Không huấn luyện trái phép",
            "Local-First Desktop Architecture · v0.1.0 · Zero Unauthorized Training",
          )}
        </span>
        <span>© 2026 ERLANG SHEN. All rights reserved.</span>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
          <div className="w-full max-w-lg border border-white/25 bg-[#050505] p-6">
            <div className="mb-4 flex items-center justify-between border-b border-white/15 pb-3">
              <div>
                <p className="font-mono-tech text-[10px] uppercase tracking-[0.25em] text-[#10b981]">
                  {t("PHẢN HỒI // THEO DÕI LỖI", "FEEDBACK // ISSUE TRACKER")}
                </p>
                <h3 className="mt-1 font-eurostile text-sm font-bold uppercase tracking-[0.15em] text-white">
                  {t("Báo lỗi & Đề xuất cải thiện", "Report a Bug or Suggestion")}
                </h3>
              </div>
              <button
                type="button"
                aria-label={t("Đóng hộp thoại", "Close modal")}
                onClick={() => setOpen(false)}
                className="border border-white/15 p-1.5 text-white/65 hover:border-white hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={onSubmit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-3 gap-2">
                {(["bug", "feature", "general"] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`border py-2 font-mono-tech text-[10px] uppercase tracking-wider transition ${
                      category === cat
                        ? "border-white bg-white font-bold text-black"
                        : "border-white/20 text-white/65 hover:border-white/50"
                    }`}
                  >
                    {cat === "bug"
                      ? t("Báo lỗi", "Bug Report")
                      : cat === "feature"
                        ? t("Cải thiện", "Improvement")
                        : t("Góp ý chung", "General")}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-mono-tech text-[10px] uppercase text-white/50">
                    {t("Phạm vi", "Scope")}
                  </label>
                  <select
                    value={scope}
                    onChange={(e) => setScope(e.target.value as FeedbackScope)}
                    className="w-full border border-white/20 bg-black px-3 py-2 text-white outline-none focus:border-white"
                  >
                    <option value="web">{t("Cổng Web", "Web Portal")}</option>
                    <option value="desktop">{t("Ứng dụng Desktop", "Desktop App")}</option>
                    <option value="ai">{t("AI & Kịch bản", "AI & Scripting")}</option>
                    <option value="billing">{t("Thanh toán QR", "QR Billing")}</option>
                    <option value="other">{t("Khác", "Other")}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-mono-tech text-[10px] uppercase text-white/50">
                    {t("Mức độ", "Severity")}
                  </label>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as FeedbackSeverity)}
                    className="w-full border border-white/20 bg-black px-3 py-2 text-white outline-none focus:border-white"
                  >
                    <option value="low">{t("Nhẹ", "Low")}</option>
                    <option value="medium">{t("Trung bình", "Medium")}</option>
                    <option value="high">{t("Nghiêm trọng", "High")}</option>
                  </select>
                </div>
              </div>

              <input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder={t(
                  "VD: Không chuyển được gói sau khi thanh toán QR",
                  "e.g. Plan did not activate after QR payment",
                )}
                className="w-full border border-white/20 bg-black px-3 py-2 text-sm text-white outline-none focus:border-white"
              />
              <textarea
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t(
                  "Mô tả bước tái hiện lỗi hoặc đề xuất cải tiến chi tiết...",
                  "Describe steps to reproduce the issue or share your suggestion...",
                )}
                className="w-full border border-white/20 bg-black px-3 py-2 text-sm text-white outline-none focus:border-white"
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t("Email liên hệ (tùy chọn)", "Contact email (optional)")}
                  className="w-full border border-white/20 bg-black px-3 py-2 text-white outline-none focus:border-white"
                />
                <label className="flex cursor-pointer items-center justify-center gap-2 border border-dashed border-white/25 px-3 py-2 text-white/65 hover:border-white hover:text-white">
                  <Upload className="h-3.5 w-3.5" />
                  <span className="truncate">{attachmentName ?? t("Đính kèm ảnh (≤2MB)", "Attach image (≤2MB)")}</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onFileChange} className="hidden" />
                </label>
              </div>

              {status && (
                <p className="border border-[#10b981]/30 bg-[#10b981]/10 px-3 py-2 font-mono-tech text-[11px] text-[#10b981]">
                  {status}
                </p>
              )}
              <button
                type="submit"
                disabled={sending}
                className="w-full border border-white bg-white py-2.5 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-black hover:bg-neutral-200 disabled:opacity-40"
              >
                {sending ? t("Đang gửi...", "Sending...") : t("Gửi phản hồi", "Send Feedback")}
              </button>
            </form>
          </div>
        </div>
      )}
    </footer>
  );
}
