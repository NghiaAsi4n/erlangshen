"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { EditorialHeader } from "@/components/EditorialHeader";
import { ErlangLogoMark } from "@/components/ErlangLogoMark";
import { useLang } from "@/lib/i18n";

export default function BrandPage() {
  const { t } = useLang();
  const [copied, setCopied] = useState<string | null>(null);

  const tokens = [
    { name: "Void Black", hex: "#000000", role: t("Nền tối điện ảnh & mực in trên giấy", "Cinema dark canvas & print ink on paper") },
    { name: "Archival White", hex: "#EAE6DC", role: t("Màu biểu trưng & nền giấy phim 35mm", "Primary emblem & 35mm archival paper surface") },
    { name: "Geometric Hairline", hex: "#A3A098", role: t("Lưới tỷ lệ vàng & đường dựng hình học", "Golden-ratio grid & Euclidean construction lines") },
    { name: "Cyber Telemetry", hex: "#10b981", role: t("Trạng thái hoạt động & xác thực (≤5%)", "Live status & verified states (≤5%)") },
  ];

  function copy(text: string) {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(text);
    setTimeout(() => setCopied(null), 1600);
  }

  return (
    <div className="min-h-screen bg-[#f2f2ee] pb-24 pt-28 text-black selection:bg-black selection:text-white">
      <div className="mx-auto max-w-6xl px-6">
        <EditorialHeader
          light
          eyebrow={t("THƯƠNG HIỆU // HỆ THỐNG THIẾT KẾ", "BRAND KIT // DESIGN SYSTEM")}
          title={t("Nhận diện thương hiệu", "Brand Guidelines")}
          description={t(
            "Biểu trưng đơn sắc đen trắng kết hợp lưỡi Tam Tiêm Lưỡng Nhận Đao, khẩu độ Thiên Nhãn và hệ lưới hình học cổ điển (tỷ lệ vàng Φ & đường dựng compa).",
            "Monochrome emblem fusing Erlang Shen's crescent halberd blades, Third-Eye optical aperture, and classical Euclidean straightedge-and-compass geometry.",
          )}
          meta="EUCLIDEAN MONOCHROME v2.1"
        />

        {/* Logo Variants */}
        <section className="mt-12 grid gap-6 md:grid-cols-2">
          <div className="flex h-56 flex-col items-center justify-center gap-4 border border-black bg-black text-[#EAE6DC]">
            <ErlangLogoMark className="h-20 w-auto text-[#EAE6DC]" aria-label="Dark mark" />
            <span className="font-eurostile-extended text-sm tracking-[0.28em]">ERLANG SHEN — ARCHIVAL ON BLACK</span>
          </div>

          <div className="flex h-56 flex-col items-center justify-center gap-4 border border-black/25 bg-[#EAE6DC] text-black">
            <ErlangLogoMark className="h-20 w-auto text-black" aria-label="Light mark" />
            <span className="font-eurostile-extended text-sm tracking-[0.28em]">ERLANG SHEN — INK ON PAPER</span>
          </div>
        </section>

        {/* Color Tokens */}
        <section className="mt-14">
          <h2 className="mb-5 font-eurostile-extended text-xl font-bold uppercase tracking-[0.06em]">
            Color Tokens
          </h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {tokens.map((t) => (
              <div key={t.hex} className="border border-black/20 bg-white">
                <div className="h-28 border-b border-black/15" style={{ backgroundColor: t.hex }} />
                <div className="space-y-2 p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-eurostile text-sm font-bold uppercase">{t.name}</span>
                    <button
                      type="button"
                      onClick={() => copy(t.hex)}
                      className="inline-flex items-center gap-1 border border-black/20 px-2 py-0.5 font-mono-tech text-[10px] hover:bg-black hover:text-white"
                    >
                      {copied === t.hex ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {t.hex}
                    </button>
                  </div>
                  <p className="text-xs text-black/65">{t.role}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Type Specimens */}
        <section className="mt-14 space-y-6 border border-black/20 bg-white p-8">
          <h2 className="font-eurostile-extended text-xl font-bold uppercase tracking-[0.06em]">Typography</h2>
          <div className="divide-y divide-black/15">
            <div className="py-5">
              <div className="font-mono-tech text-[10px] uppercase text-black/50">DISPLAY — MICHROMA (font-eurostile-extended)</div>
              <div className="mt-2 font-eurostile-extended text-3xl uppercase tracking-[0.08em]">
                CREATIVE FILM FOR YOU
              </div>
            </div>
            <div className="py-5">
              <div className="font-mono-tech text-[10px] uppercase text-black/50">SUBHEAD — EXO 2 (font-eurostile)</div>
              <div className="mt-2 font-eurostile text-2xl uppercase tracking-[0.12em]">
                LOCAL-FIRST AI DIRECTOR STUDIO
              </div>
            </div>
            <div className="py-5">
              <div className="font-mono-tech text-[10px] uppercase text-black/50">BODY — SPACE GROTESK (font-grotesk)</div>
              <p className="mt-2 max-w-2xl text-base leading-relaxed text-black/80">
                Every film already holds its story. Erlang Shen indexes frames locally, drafts narration scripts, and exports MP4 via FFmpeg.
              </p>
            </div>
            <div className="py-5">
              <div className="font-mono-tech text-[10px] uppercase text-black/50">TELEMETRY — GEIST MONO (font-mono-tech)</div>
              <div className="mt-2 font-mono-tech text-sm">
                00:01:24.500 · SHA256 · h264_nvenc · 1080p · -14.0 LUFS
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
