"use client";

import Link from "next/link";
import { useState } from "react";
import { EditorialHeader } from "@/components/EditorialHeader";
import { api } from "@/lib/api";
import { useLang } from "@/lib/i18n";

export default function SupportPage() {
  const { t } = useLang();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const faqGroups = [
    {
      title: t("01 // Cài đặt & Khởi chạy", "01 // Install & Set Up"),
      items: [
        {
          q: t("Erlang Shen hỗ trợ những hệ điều hành nào?", "Which operating systems are supported?"),
          a: t(
            "Bản v0.1.0 hỗ trợ Windows 10/11 64-bit (.exe NSIS) và macOS Apple Silicon (.dmg). Gói Linux (.deb & AppImage) đang trong lộ trình RM-04.",
            "v0.1.0 supports Windows 10/11 64-bit (.exe NSIS) and macOS Apple Silicon (.dmg). Linux packages (.deb & AppImage) are scheduled in RM-04.",
          ),
        },
        {
          q: t("Ứng dụng hỗ trợ định dạng video nào?", "Which video formats are supported?"),
          a: t(
            "Hỗ trợ MP4, MOV, MKV, AVI, WebM cục bộ qua FFmpeg/ffprobe, và nhập metadata/chapter trực tiếp từ URL YouTube thông qua yt-dlp.",
            "Supports local MP4, MOV, MKV, AVI, and WebM via FFmpeg/ffprobe, plus YouTube URL metadata and chapters via yt-dlp.",
          ),
        },
        {
          q: t("Cơ chế ghép nối Desktop App hoạt động thế nào?", "How does Desktop App pairing work?"),
          a: t(
            "Desktop App tạo phiên desktop_flow kèm mã HWID SHA-256, mở trình duyệt tới /desktop-auth để bạn xác nhận, sau đó tự động nhận JWT và đồng bộ gói bản quyền.",
            "Desktop App creates a one-time desktop_flow with your SHA-256 HWID, opens /desktop-auth in your browser for approval, then receives a JWT and syncs your license.",
          ),
        },
      ],
    },
    {
      title: t("02 // Dựng phim & AI Engine", "02 // Editing & AI Engine"),
      items: [
        {
          q: t("Erlang Shen có upload video gốc của tôi lên cloud không?", "Does Erlang Shen upload my raw footage to the cloud?"),
          a: t(
            "Không. Toàn bộ quá trình đọc video, tách cảnh, trích xuất thumbnail và xuất MP4 đều chạy local-first trên máy trạm của bạn qua Local Engine (:18920) & FFmpeg.",
            "No. All ingestion, scene detection, thumbnail extraction, and MP4 rendering run local-first on your machine via Local Engine (:18920) and FFmpeg.",
          ),
        },
        {
          q: t("Tôi có thể dùng giọng đọc Vbee hoặc Edge-TTS khi chạy offline không?", "Can I use Vbee or Edge-TTS in offline/dev mode?"),
          a: t(
            "Có. AI Gateway hỗ trợ Vbee Neural TTS (gói Pro/Ultra), Edge-TTS (từ Free/Plus trở lên) và chế độ offline-mock để kiểm thử quy trình trước khi gắn API key.",
            "Yes. AI Gateway supports Vbee Neural TTS (Pro/Ultra), Edge-TTS (Free/Plus+), and an offline-mock mode to test workflows before configuring API keys.",
          ),
        },
        {
          q: t("Dự án .esproj được lưu ở đâu?", "Where are .esproj project files saved?"),
          a: t(
            "Desktop App tự động lưu manifest JSON .esproj kèm checksum SHA-256 tại thư mục cấu hình cục bộ (APPDATA/ErlangShen/projects) và cho phép Export/Import file .esproj.",
            "Desktop App saves deterministic .esproj JSON manifests with SHA-256 checksums in your local data folder (APPDATA/ErlangShen/projects) and supports Export/Import.",
          ),
        },
      ],
    },
    {
      title: t("03 // Tài khoản & Thanh toán VietQR", "03 // Account & VietQR Billing"),
      items: [
        {
          q: t("Sau khi chuyển khoản VietQR bao lâu gói được kích hoạt?", "How fast does VietQR payment activate my plan?"),
          a: t(
            "Trong môi trường dev/sandbox bạn có thể bấm xác nhận ngay trên modal. Với môi trường production, Admin/Webhook đối chiếu mã nội dung chuyển khoản ES... để kích hoạt tự động.",
            "In dev/sandbox mode you can confirm directly in the checkout modal. In production, webhook or admin reconciliation verifies the ES... memo code to activate automatically.",
          ),
        },
        {
          q: t("Tôi có thể thu hồi máy trạm cũ không?", "Can I revoke an old workstation?"),
          a: t(
            "Có. Vào Cổng Studio → Devices để thu hồi HWID máy cũ và giải phóng slot workstation ngay lập tức.",
            "Yes. Open Studio Portal → Devices to revoke an old HWID and immediately free up the workstation slot.",
          ),
        },
      ],
    },
  ];

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus(null);
    setError(null);
    setSending(true);
    try {
      await api.submitContact({ name, email, subject, message, source: "support" });
      setStatus(
        t(
          "Đã gửi yêu cầu hỗ trợ thành công. Đội ngũ sẽ phản hồi qua email trong vòng 24 giờ.",
          "Support ticket submitted. Our team will respond by email within 24 hours.",
        ),
      );
      setName("");
      setEmail("");
      setSubject("");
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Không thể gửi yêu cầu hỗ trợ.", "Could not submit ticket."));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-6 pb-24 pt-28">
      <EditorialHeader
        eyebrow={t("HỖ TRỢ // CÂU HỎI & YÊU CẦU", "SUPPORT // FAQ & TICKETS")}
        title={t("Trung tâm hỗ trợ", "Support Center")}
        description={t(
          "Giải đáp nhanh về cài đặt Desktop Studio, Local Engine FFmpeg, bản quyền HWID và thanh toán VietQR.",
          "Answers on Desktop Studio setup, Local Engine FFmpeg, HWID licensing, and VietQR billing.",
        )}
        meta="SLA < 24H"
      />

      <div className="mt-12 grid gap-12 lg:grid-cols-12">
        <div className="space-y-10 lg:col-span-7">
          {faqGroups.map((group) => (
            <section key={group.title}>
              <h2 className="mb-4 font-mono-tech text-xs uppercase tracking-[0.22em] text-white/60">
                {group.title}
              </h2>
              <div className="divide-y divide-white/15 border border-white/20">
                {group.items.map((item) => (
                  <div key={item.q} className="bg-[#050505] p-6">
                    <h3 className="font-eurostile text-sm font-semibold uppercase tracking-[0.06em] text-white">
                      {item.q}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-white/65">{item.a}</p>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        <aside className="lg:col-span-5">
          <div className="sticky top-24 border border-white/25 bg-[#050505] p-7">
            <p className="font-mono-tech text-[10px] uppercase tracking-[0.24em] text-[#10b981]">
              {t("GỬI YÊU CẦU", "SUBMIT TICKET")}
            </p>
            <h2 className="mt-2 font-eurostile-extended text-lg font-bold uppercase text-white">
              {t("Gửi yêu cầu hỗ trợ", "Contact Support")}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-white/55">
              {t("Hoặc gửi email trực tiếp tới ", "Or email us directly at ")}
              <span className="font-mono-tech text-white">support@erlangshen.app</span>.
            </p>

            <form onSubmit={onSubmit} className="mt-6 space-y-4 text-xs">
              <div>
                <label className="mb-1 block font-mono-tech text-[10px] uppercase text-white/50">
                  {t("Họ và tên", "Full Name")}
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("Nguyễn Văn A", "Alex Nguyen")}
                  className="w-full border border-white/20 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-white"
                />
              </div>
              <div>
                <label className="mb-1 block font-mono-tech text-[10px] uppercase text-white/50">Email</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@studio.com"
                  className="w-full border border-white/20 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-white"
                />
              </div>
              <div>
                <label className="mb-1 block font-mono-tech text-[10px] uppercase text-white/50">
                  {t("Chủ đề", "Subject")}
                </label>
                <input
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder={t("VD: Lỗi FFmpeg không nhận codec NVENC", "e.g. FFmpeg NVENC encoder not detected")}
                  className="w-full border border-white/20 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-white"
                />
              </div>
              <div>
                <label className="mb-1 block font-mono-tech text-[10px] uppercase text-white/50">
                  {t("Nội dung", "Details")}
                </label>
                <textarea
                  required
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={t(
                    "Mô tả hệ điều hành, phiên bản app và chi tiết sự cố...",
                    "Include your OS, app version, and details about the issue...",
                  )}
                  className="w-full border border-white/20 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-white"
                />
              </div>
              {status && (
                <p className="border border-[#10b981]/40 bg-[#10b981]/10 p-3 font-mono-tech text-[11px] text-[#10b981]">
                  {status}
                </p>
              )}
              {error && (
                <p className="border border-red-400/35 bg-red-500/10 p-3 font-mono-tech text-[11px] text-red-200">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={sending}
                className="w-full border border-white bg-white py-3 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-black hover:bg-neutral-200 disabled:opacity-40"
              >
                {sending ? t("Đang gửi...", "Sending...") : t("Gửi yêu cầu", "Submit Ticket")}
              </button>
            </form>

            <div className="mt-6 border-t border-white/15 pt-4 font-mono-tech text-[11px] text-white/50">
              {t("Cần quản lý thiết bị hoặc đơn hàng? ", "Need to manage devices or orders? ")}
              <Link href="/portal" className="text-white underline underline-offset-4">
                {t("Mở Cổng Studio", "Open Studio Portal")}
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
