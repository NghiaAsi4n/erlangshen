"use client";

import { EditorialHeader } from "@/components/EditorialHeader";
import { useLang } from "@/lib/i18n";

const SECTIONS = [
  {
    title: "01. Kiến trúc Local-First & Phạm vi thu thập",
    body: "Toàn bộ tệp video nguồn, quá trình tách cảnh FFmpeg và xuất MP4 diễn ra trực tiếp trên máy trạm của bạn. Hệ thống backend chỉ lưu trữ thông tin tài khoản, phiên đăng nhập, bản quyền thiết bị (HWID hash SHA-256), đơn hàng thanh toán và lịch sử trừ AI credits.",
  },
  {
    title: "02. Xác thực & Bảo mật tài khoản",
    body: "Bạn đăng nhập bằng Google: chúng tôi chỉ nhận mã định danh, email và tên hiển thị của tài khoản, không bao giờ nhận mật khẩu Google của bạn. Desktop Pairing sử dụng luồng một lần desktop_flow kèm poll_token; mã truy cập JWT có thể bị thu hồi tức thì qua Portal → Sessions.",
  },
  {
    title: "03. Dữ liệu gửi qua AI Gateway",
    body: "Khi bạn chủ động gọi sinh kịch bản hoặc tổng hợp giọng đọc, văn bản mô tả cảnh/kịch bản sẽ được chuyển tới nhà cung cấp bạn cấu hình (Gemini, OpenAI, Vbee hoặc Edge-TTS). Khi không cấu hình API key, AI Gateway chạy ở chế độ offline-mock cục bộ.",
  },
  {
    title: "04. Quyền của người dùng (GDPR / CCPA / NĐ 13/2023)",
    body: "Bạn có quyền xem, cập nhật tùy chọn, thu hồi thiết bị HWID, đăng xuất mọi phiên từ xa và yêu cầu xuất hoặc xóa toàn bộ dữ liệu tài khoản qua support@erlangshen.app (thời hạn xử lý ≤ 30 ngày).",
  },
];

export default function PrivacyPage() {
  const { t } = useLang();
  return (
    <div className="mx-auto max-w-4xl px-6 pb-24 pt-28">
      <EditorialHeader
        eyebrow={t("CHÍNH SÁCH // BẢO MẬT", "POLICIES // PRIVACY")}
        title={t("Chính sách bảo mật", "Privacy Policy")}
        description={t(
          "Hiệu lực từ tháng 12/2026 — phản ánh chính xác kiến trúc kỹ thuật local-first của Erlang Shen.",
          "Effective December 2026 — reflects Erlang Shen's local-first desktop architecture.",
        )}
        meta="DECREE 13/2023 & GDPR"
      />

      <div className="mt-12 space-y-6">
        {SECTIONS.map((s) => (
          <section key={s.title} className="border border-white/20 bg-[#050505] p-7">
            <h2 className="font-eurostile text-base font-bold uppercase text-white">{s.title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-white/70">{s.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
