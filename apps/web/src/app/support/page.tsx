"use client";

import Link from "next/link";
import { useState } from "react";
import { EditorialHeader } from "@/components/EditorialHeader";
import { api } from "@/lib/api";

const FAQ_GROUPS = [
  {
    title: "01 // Cài đặt & Khởi chạy",
    items: [
      {
        q: "Erlang Shen hỗ trợ những hệ điều hành nào?",
        a: "Bản v0.1.0 hỗ trợ Windows 10/11 64-bit (.exe NSIS) và macOS Apple Silicon (.dmg). Gói Linux (.deb & AppImage) đang trong lộ trình RM-04.",
      },
      {
        q: "Ứng dụng hỗ trợ định dạng video nào?",
        a: "Hỗ trợ MP4, MOV, MKV, AVI, WebM cục bộ qua FFmpeg/ffprobe, và nhập metadata/chapter trực tiếp từ URL YouTube thông qua yt-dlp.",
      },
      {
        q: "Cơ chế ghép nối Desktop App hoạt động thế nào?",
        a: "Desktop App tạo phiên desktop_flow kèm mã HWID SHA-256, mở trình duyệt tới /desktop-auth để bạn xác nhận, sau đó tự động nhận JWT và đồng bộ gói bản quyền.",
      },
    ],
  },
  {
    title: "02 // Dựng phim & AI Engine",
    items: [
      {
        q: "Erlang Shen có upload video gốc của tôi lên cloud không?",
        a: "Không. Toàn bộ quá trình đọc video, tách cảnh, trích xuất thumbnail và xuất MP4 đều chạy local-first trên máy trạm của bạn qua Local Engine (:18920) & FFmpeg.",
      },
      {
        q: "Tôi có thể dùng giọng đọc Vbee hoặc Edge-TTS khi chạy offline không?",
        a: "Có. AI Gateway hỗ trợ Vbee Neural TTS (gói Pro/Ultra), Edge-TTS (từ Free/Plus trở lên) và chế độ offline-mock để kiểm thử quy trình dựng phim trước khi gắn API key.",
      },
      {
        q: "Dự án .esproj được lưu ở đâu?",
        a: "Desktop App tự động lưu manifest JSON .esproj kèm checksum SHA-256 tại thư mục cấu hình cục bộ (APPDATA/ErlangShen/projects) và cho phép Export/Import file .esproj.",
      },
    ],
  },
  {
    title: "03 // Tài khoản & Thanh toán VietQR",
    items: [
      {
        q: "Sau khi chuyển khoản VietQR bao lâu gói được kích hoạt?",
        a: "Trong môi trường dev/sandbox bạn có thể bấm xác nhận ngay trên modal. Với môi trường production, Admin/Webhook đối chiếu mã nội dung chuyển khoản ES... để kích hoạt tự động.",
      },
      {
        q: "Tôi có thể nâng cấp gói hoặc thu hồi máy trạm cũ không?",
        a: "Có. Vào Studio Portal → Devices để thu hồi HWID máy cũ và giải phóng slot workstation ngay lập tức.",
      },
    ],
  },
];

export default function SupportPage() {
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
      await api.submitContact({ name, email, subject, message, source: "support" });
      setStatus("Đã gửi yêu cầu hỗ trợ thành công. Đội ngũ sẽ phản hồi qua email trong vòng 24 giờ.");
      setName("");
      setEmail("");
      setSubject("");
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể gửi yêu cầu hỗ trợ.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-6 pb-24 pt-28">
      <EditorialHeader
        eyebrow="SUPPORT // FAQ & TICKETS"
        title="Trung tâm hỗ trợ"
        description="Giải đáp nhanh về cài đặt Desktop Studio, Local Engine FFmpeg, bản quyền HWID và thanh toán VietQR."
        meta="SLA < 24H"
      />

      <div className="mt-12 grid gap-12 lg:grid-cols-12">
        <div className="space-y-10 lg:col-span-7">
          {FAQ_GROUPS.map((group) => (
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
              SUBMIT TICKET
            </p>
            <h2 className="mt-2 font-eurostile-extended text-lg font-bold uppercase text-white">
              Gửi yêu cầu hỗ trợ
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-white/55">
              Hoặc gửi email trực tiếp tới{" "}
              <span className="font-mono-tech text-white">support@erlangshen.app</span>.
            </p>

            <form onSubmit={onSubmit} className="mt-6 space-y-4 text-xs">
              <div>
                <label className="mb-1 block font-mono-tech text-[10px] uppercase text-white/50">Họ và tên</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nguyễn Văn A"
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
                <label className="mb-1 block font-mono-tech text-[10px] uppercase text-white/50">Chủ đề</label>
                <input
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="VD: Lỗi FFmpeg không nhận codec NVENC"
                  className="w-full border border-white/20 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-white"
                />
              </div>
              <div>
                <label className="mb-1 block font-mono-tech text-[10px] uppercase text-white/50">Nội dung</label>
                <textarea
                  required
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Mô tả hệ điều hành, phiên bản app và chi tiết sự cố..."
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
                {sending ? "Đang gửi..." : "Gửi yêu cầu"}
              </button>
            </form>

            <div className="mt-6 border-t border-white/15 pt-4 font-mono-tech text-[11px] text-white/50">
              Cần quản lý thiết bị hoặc đơn hàng?{" "}
              <Link href="/portal" className="text-white underline underline-offset-4">
                Mở Studio Portal
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
