"use client";

import { EditorialHeader } from "@/components/EditorialHeader";
import { useLang } from "@/lib/i18n";

const PILLARS = [
  {
    num: "01",
    title: "Copyright & Transformative Fair Use",
    bodyEn: "Erlang Shen is a tool for editing, summarising and commentary. Creators are responsible for having the rights to their source footage and published work.",
    bodyVi: "Erlang Shen là công cụ hỗ trợ biên tập, tóm tắt và bình luận. Người sáng tạo chịu trách nhiệm bảo đảm quyền sử dụng hợp pháp đối với tư liệu đầu vào và nội dung xuất bản.",
  },
  {
    num: "02",
    title: "Voice Synthesis Consent",
    bodyEn: "Speech synthesis (Vbee / Edge-TTS) must not be used to impersonate people without consent, to deceive, or to spread harmful misinformation.",
    bodyVi: "Chúng tôi không cho phép sử dụng TTS (Vbee / Edge-TTS) để mạo danh cá nhân khi chưa có sự đồng thuận, lừa đảo hoặc phát tán thông tin sai lệch gây hại.",
  },
  {
    num: "03",
    title: "Zero Unauthorized Training",
    bodyEn: "Erlang Shen never uses your local videos, .esproj files or private scripts to train AI models.",
    bodyVi: "Erlang Shen tuyệt đối không dùng video cục bộ, file .esproj hay kịch bản riêng tư của người dùng để huấn luyện mô hình AI.",
  },
  {
    num: "04",
    title: "Integrity & SHA-256 Verification",
    bodyVi: "Mỗi bản phát hành Desktop Studio đều công bố mã băm SHA-256 để bạn xác minh tính toàn vẹn trước khi cài đặt.",
    bodyEn: "Every Desktop Studio release is published with a SHA-256 hash, so you can verify it before installing.",
  },
];

export default function SafetyPage() {
  const { t } = useLang();
  return (
    <div className="mx-auto max-w-5xl px-6 pb-24 pt-28">
      <EditorialHeader
        eyebrow={t("CHÍNH SÁCH // AN TOÀN & ĐẠO ĐỨC AI", "POLICIES // TRUST & SAFETY")}
        title={t("An toàn & Đạo đức AI", "AI Trust & Safety")}
        description={t(
          "Bốn nguyên tắc cốt lõi bảo vệ người sáng tạo, quyền riêng tư dữ liệu cục bộ và tính minh bạch trong quy trình sản xuất phim có AI hỗ trợ.",
          "Four core principles protecting creators, local-first data privacy, and transparency in AI-assisted film production.",
        )}
        meta="UPDATED: DEC 2026"
      />

      <div className="mt-12 grid gap-6 md:grid-cols-2">
        {PILLARS.map((p) => (
          <section key={p.num} className="border border-white/20 bg-[#050505] p-7">
            <div className="font-mono-tech text-xs text-[#10b981]">{p.num}</div>
            <h2 className="mt-2 font-eurostile text-lg font-bold uppercase text-white">{p.title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-white/65">{t(p.bodyVi, p.bodyEn)}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
