"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { EditorialHeader } from "@/components/EditorialHeader";

const TOKENS = [
  { name: "Void Black", hex: "#000000", role: "Primary dark canvas & ink on paper" },
  { name: "Warm Paper", hex: "#f2f2ee", role: "Editorial light bands & documentation" },
  { name: "Architectural Ash", hex: "#d9d9d9", role: "Specimen plates & secondary hairline accents" },
  { name: "Cyber Telemetry", hex: "#10b981", role: "Status pulses, active licenses & verified states (≤5%)" },
];

export default function BrandPage() {
  const [copied, setCopied] = useState<string | null>(null);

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
          eyebrow="BRAND KIT // DESIGN SYSTEM"
          title="Nhận diện thương hiệu"
          description="Quy chuẩn logo hình học lăng trụ kép, bảng màu đơn sắc kiến trúc và hệ typography dành cho Erlang Shen."
          meta="EDITORIAL MONOCHROME v1.0"
        />

        {/* Logo Variants */}
        <section className="mt-12 grid gap-6 md:grid-cols-2">
          <div className="flex h-56 flex-col items-center justify-center gap-4 border border-black bg-black text-white">
            <svg viewBox="0 0 250 200" className="h-14 w-auto fill-current" aria-label="Dark mark">
              <polygon points="105,0 212,0 92,112 0,112" />
              <polygon points="158,88 250,88 145,200 38,200" />
            </svg>
            <span className="font-eurostile-extended text-sm tracking-[0.28em]">ERLANG SHEN — DARK</span>
          </div>

          <div className="flex h-56 flex-col items-center justify-center gap-4 border border-black/25 bg-white text-black">
            <svg viewBox="0 0 250 200" className="h-14 w-auto fill-current" aria-label="Light mark">
              <polygon points="105,0 212,0 92,112 0,112" />
              <polygon points="158,88 250,88 145,200 38,200" />
            </svg>
            <span className="font-eurostile-extended text-sm tracking-[0.28em]">ERLANG SHEN — LIGHT</span>
          </div>
        </section>

        {/* Color Tokens */}
        <section className="mt-14">
          <h2 className="mb-5 font-eurostile-extended text-xl font-bold uppercase tracking-[0.06em]">
            Color Tokens
          </h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {TOKENS.map((t) => (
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
