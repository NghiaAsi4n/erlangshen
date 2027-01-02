"use client";

import { EditorialHeader } from "@/components/EditorialHeader";
import { useLang } from "@/lib/i18n";

const SECTIONS = [
  {
    titleVi: "01. Kiến trúc Local-First & Phạm vi thu thập",
    titleEn: "01. Local-first architecture & what we collect",
    bodyEn: "Source videos, FFmpeg scene detection, speech recognition and MP4 export stay on your workstation. Our servers only store account details, sign-in sessions, device licences (SHA-256 hardware id), payment orders and AI credit history.",
    bodyVi: "Toàn bộ tệp video nguồn, quá trình tách cảnh FFmpeg, nhận dạng lời thoại và xuất MP4 diễn ra trực tiếp trên máy trạm của bạn. Hệ thống backend chỉ lưu trữ thông tin tài khoản, phiên đăng nhập, bản quyền thiết bị (HWID hash SHA-256), đơn hàng thanh toán và lịch sử trừ AI credits.",
  },
  {
    titleVi: "02. Xác thực & Bảo mật tài khoản",
    titleEn: "02. Sign-in & account security",
    bodyEn: "You sign in with Google: we receive only your account id, email and display name, never your Google password. Desktop pairing uses a one-time desktop_flow with a poll_token, and sessions can be revoked in Portal → Sessions.",
    bodyVi: "Bạn đăng nhập bằng Google: chúng tôi chỉ nhận mã định danh, email và tên hiển thị của tài khoản, không bao giờ nhận mật khẩu Google của bạn. Desktop Pairing sử dụng luồng một lần desktop_flow kèm poll_token; các phiên đăng nhập có thể thu hồi trong Portal → Sessions.",
  },
  {
    titleVi: "03. Dữ liệu gửi qua AI Gateway",
    titleEn: "03. Data sent through the AI Gateway",
    bodyVi: "Khi bạn yêu cầu viết kịch bản, mốc thời gian, ghi chú và lời thoại của các cảnh được gửi tới Gemini, DeepSeek (công ty tại Trung Quốc) hoặc OpenAI, tùy model được dùng. Model có nhãn \"Bên thứ ba\" đi qua một máy chủ trung gian không thuộc các hãng này. Khi bạn tạo giọng đọc, nội dung kịch bản được gửi tới Vbee hoặc Edge-TTS. Hình ảnh và âm thanh của phim không được gửi đi.",
    bodyEn: "When you ask for a script, the times, notes and dialogue of your scenes are sent to Gemini, DeepSeek (a company in China) or OpenAI, depending on the model used. Models marked \"Third party\" go through an intermediary server that does not belong to these companies. When you create a voiceover, the script text is sent to Vbee or Edge-TTS. The picture and sound of your film are never sent.",
  },
  {
    titleVi: "04. Quyền của người dùng (GDPR / CCPA / NĐ 13/2023)",
    titleEn: "04. Your rights (GDPR / CCPA / Decree 13/2023)",
    bodyEn: "You can view and change your preferences, revoke devices, sign out every session remotely, and ask for an export or deletion of all account data at support@erlangshen.app (handled within 30 days).",
    bodyVi: "Bạn có quyền xem, cập nhật tùy chọn, thu hồi thiết bị HWID, đăng xuất mọi phiên từ xa và yêu cầu xuất hoặc xóa toàn bộ dữ liệu tài khoản qua support@erlangshen.app (thời hạn xử lý ≤ 30 ngày).",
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
          <section key={s.titleEn} className="border border-white/20 bg-[#050505] p-7">
            <h2 className="font-eurostile text-base font-bold uppercase text-white">{t(s.titleVi, s.titleEn)}</h2>
            <p className="mt-3 text-sm leading-relaxed text-white/70">{t(s.bodyVi, s.bodyEn)}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
