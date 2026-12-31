"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import type { PromptPreset } from "@erlangshen/contracts";
import { EditorialHeader } from "@/components/EditorialHeader";
import { api } from "@/lib/api";
import { useLang } from "@/lib/i18n";

const FALLBACK_PRESETS: PromptPreset[] = [
  {
    id: "prs_noir",
    code: "PRS-01",
    name: "Noir Suspense Recap",
    genre: "FILM RECAP",
    tone: "dramatic",
    default_tempo: 0.92,
    description: "Low-register narrative tension with deliberate pauses before every major reveal.",
    prompt_template: "Recap in noir thriller style. Open with an atmospheric hook, keep sentences crisp, emphasize moral ambiguity.",
    pacing_curve: [32, 48, 40, 62, 55, 78, 70, 94, 82, 46],
  },
  {
    id: "prs_cinema",
    code: "PRS-02",
    name: "Cinematic Essay",
    genre: "SCENE ESSAY",
    tone: "cinematic",
    default_tempo: 1.0,
    description: "Balanced visual storytelling focusing on blocking, lighting motifs, and character arcs.",
    prompt_template: "Write a reflective video-essay narration connecting visual framing and lighting choices to character arcs.",
    pacing_curve: [28, 36, 48, 52, 60, 64, 72, 68, 54, 42],
  },
  {
    id: "prs_doc",
    code: "PRS-03",
    name: "Investigative Documentary",
    genre: "DOCUMENTARY",
    tone: "documentary",
    default_tempo: 0.96,
    description: "Structured chronological exposition grounded in dates, evidence, and witness beats.",
    prompt_template: "Narrate like an investigative documentary. Separate fact from inference and transition smoothly between acts.",
    pacing_curve: [40, 44, 50, 56, 62, 58, 70, 74, 60, 48],
  },
  {
    id: "prs_short",
    code: "PRS-04",
    name: "High-Retention Short",
    genre: "ANALOG LAB",
    tone: "fast-paced",
    default_tempo: 1.18,
    description: "Punchy 60-90s vertical-ready script built around 3-second pattern interrupts.",
    prompt_template: "Craft a fast-paced recap under 90 seconds with a bold 3-second opening hook and escalating curiosity loops.",
    pacing_curve: [82, 68, 76, 84, 72, 90, 86, 95, 88, 64],
  },
];

const CHANNELS = [
  { name: "GitHub Repository", handle: "NghiaAsi4n/erlangshen", href: "https://github.com/NghiaAsi4n/erlangshen" },
  { name: "Discord Studio", handle: "Community server", href: "https://discord.com/" },
  { name: "YouTube Showcase", handle: "Creator reels", href: "https://youtube.com/" },
  { name: "X Creator Feed", handle: "Release updates", href: "https://x.com/" },
];

export default function CommunityPage() {
  const { t } = useLang();
  const [presets, setPresets] = useState<PromptPreset[]>(FALLBACK_PRESETS);
  const [selectedId, setSelectedId] = useState(FALLBACK_PRESETS[0].id);
  const [tempo, setTempo] = useState<0.85 | 1.0 | 1.25>(1.0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api
      .getPresets()
      .then((res) => {
        if (res.items?.length) setPresets(res.items);
      })
      .catch(() => {});
  }, []);

  const active = presets.find((p) => p.id === selectedId) ?? presets[0];

  function copyPrompt() {
    navigator.clipboard?.writeText(active.prompt_template).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="mx-auto max-w-6xl px-6 pb-24 pt-28">
      <EditorialHeader
        eyebrow={t("CỘNG ĐỒNG // PRESET & KÊNH", "COMMUNITY // PRESETS & CHANNELS")}
        title={t("Cộng đồng sáng tạo", "Creator Community")}
        description={t(
          "Chia sẻ preset nhịp phim, cấu trúc prompt đạo diễn và file dự án .esproj cùng các nhà sáng tạo Erlang Shen.",
          "Share narrative pacing presets, director prompts, and .esproj project templates with Erlang Shen creators.",
        )}
        meta="OPEN PRESET CATALOG"
      />

      {/* Channels */}
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {CHANNELS.map((ch) => (
          <a
            key={ch.name}
            href={ch.href}
            target="_blank"
            rel="noreferrer"
            className="border border-white/20 bg-[#050505] p-5 transition hover:border-white"
          >
            <div className="font-eurostile text-sm font-bold uppercase text-white">{ch.name}</div>
            <div className="mt-1 font-mono-tech text-[11px] text-[#10b981]">{ch.handle} →</div>
          </a>
        ))}
      </div>

      {/* Interactive Narrative Prompt & Pacing Preset Analyzer */}
      <section className="mt-14 border border-white/25 bg-[#050505] p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-5">
          <div>
            <p className="font-mono-tech text-[10px] uppercase tracking-[0.22em] text-[#10b981]">
              LIVE FROM /API/V1/AI/PRESETS
            </p>
            <h2 className="mt-1 font-eurostile-extended text-xl font-bold uppercase text-white">
              Narrative Prompt &amp; Pacing Presets
            </h2>
          </div>
          <div className="flex items-center gap-2 font-mono-tech text-xs">
            <span className="text-white/50">Tempo:</span>
            {([0.85, 1.0, 1.25] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTempo(t)}
                className={`border px-3 py-1 ${
                  tempo === t ? "border-white bg-white text-black font-bold" : "border-white/20 text-white/65"
                }`}
              >
                {t.toFixed(2)}x
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-4">
            {presets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedId(p.id)}
                className={`w-full border p-4 text-left transition ${
                  p.id === active.id
                    ? "border-white bg-white/[0.06]"
                    : "border-white/15 bg-black hover:border-white/40"
                }`}
              >
                <div className="flex justify-between font-mono-tech text-[10px] text-[#10b981]">
                  <span>{p.code}</span>
                  <span>{p.genre}</span>
                </div>
                <div className="mt-1 font-eurostile text-sm font-bold uppercase text-white">{p.name}</div>
              </button>
            ))}
          </div>

          <div className="flex flex-col justify-between space-y-6 lg:col-span-8">
            <div>
              <p className="text-sm text-white/75">{active.description}</p>
              <div className="mt-5 flex h-32 items-end gap-2 border border-white/15 bg-black p-4">
                {active.pacing_curve.map((val, idx) => {
                  const scaled = Math.min(100, Math.round(val * tempo));
                  return (
                    <div key={idx} className="flex flex-1 flex-col items-center gap-1 h-full justify-end">
                      <div
                        className="w-full bg-white transition-all duration-300"
                        style={{ height: `${scaled}%` }}
                      />
                      <span className="font-mono-tech text-[9px] text-white/40">{idx + 1}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3 border border-white/15 bg-black p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-[10px] uppercase text-white/50">Director Prompt Template</span>
                <button
                  type="button"
                  onClick={copyPrompt}
                  className="inline-flex items-center gap-1.5 border border-white/25 px-3 py-1 font-mono-tech text-[10px] uppercase text-white hover:bg-white hover:text-black"
                >
                  {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copied ? "Copied" : "Copy Prompt"}
                </button>
              </div>
              <p className="font-mono-tech text-xs leading-relaxed text-white/80">{active.prompt_template}</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
