"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { EditorialHeader } from "@/components/EditorialHeader";
import { useLang } from "@/lib/i18n";

const SAMPLES = [
  {
    id: "es_noir_01",
    title: "Blackwood Chronicle Recap",
    category: "FILM RECAP",
    img: "/cinema/hallway.jpg",
    duration: "01:42",
    encoder: "h264_nvenc",
    voice: "Edge-TTS — Nam Minh (0.95x)",
    resolution: "1080p",
    scenes: [
      { index: 1, start_ms: 0, end_ms: 18000, summary: "Cold open in rain-soaked corridor" },
      { index: 2, start_ms: 18000, end_ms: 52000, summary: "Interrogation room reveal" },
      { index: 3, start_ms: 52000, end_ms: 102000, summary: "Final betrayal & closing frame" },
    ],
  },
  {
    id: "es_doc_02",
    title: "Night Transit Documentary",
    category: "DOCUMENTARY",
    img: "/cinema/subway.jpg",
    duration: "03:15",
    encoder: "libx264",
    voice: "Edge-TTS — Hoài My (1.00x)",
    resolution: "1080p",
    scenes: [
      { index: 1, start_ms: 0, end_ms: 42000, summary: "Empty terminal at 02:14 AM" },
      { index: 2, start_ms: 42000, end_ms: 118000, summary: "Shift handover & dispatch logs" },
      { index: 3, start_ms: 118000, end_ms: 195000, summary: "First sunrise commuter wave" },
    ],
  },
  {
    id: "es_essay_03",
    title: "Mask & Identity Study",
    category: "ESSAY & SHORTS",
    img: "/cinema/mask.jpg",
    duration: "01:08",
    encoder: "h264_videotoolbox",
    voice: "Edge-TTS — Christopher (1.05x)",
    resolution: "4k",
    scenes: [
      { index: 1, start_ms: 0, end_ms: 22000, summary: "Close-up framing symmetry" },
      { index: 2, start_ms: 22000, end_ms: 68000, summary: "Color contrast & narrative dualism" },
    ],
  },
  {
    id: "es_recap_04",
    title: "Office After Hours",
    category: "FILM RECAP",
    img: "/cinema/office.jpg",
    duration: "02:04",
    encoder: "h264_nvenc",
    voice: "Edge-TTS — Hoài My (1.05x)",
    resolution: "1080p",
    scenes: [
      { index: 1, start_ms: 0, end_ms: 34000, summary: "Fluorescent silence & phone ring" },
      { index: 2, start_ms: 34000, end_ms: 124000, summary: "Escalation across three acts" },
    ],
  },
  {
    id: "es_essay_05",
    title: "Solitary Rider Montage",
    category: "ESSAY & SHORTS",
    img: "/cinema/rider.jpg",
    duration: "00:58",
    encoder: "h264_nvenc",
    voice: "Edge-TTS — Nam Minh (1.15x)",
    resolution: "1080p",
    scenes: [
      { index: 1, start_ms: 0, end_ms: 28000, summary: "Low-angle tracking shot" },
      { index: 2, start_ms: 28000, end_ms: 58000, summary: "Horizon fade & title card" },
    ],
  },
  {
    id: "es_doc_06",
    title: "Portrait in Monochrome",
    category: "DOCUMENTARY",
    img: "/cinema/portrait.jpg",
    duration: "02:45",
    encoder: "libx264",
    voice: "Edge-TTS — Nam Minh (0.90x)",
    resolution: "4k",
    scenes: [
      { index: 1, start_ms: 0, end_ms: 60000, summary: "Opening archival still" },
      { index: 2, start_ms: 60000, end_ms: 165000, summary: "Oral history cadence" },
    ],
  },
];

const FILTERS = ["ALL", "FILM RECAP", "DOCUMENTARY", "ESSAY & SHORTS"] as const;

export default function ProjectShowcasePage() {
  const { t } = useLang();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("ALL");
  const [selectedId, setSelectedId] = useState(SAMPLES[0].id);

  const visible = filter === "ALL" ? SAMPLES : SAMPLES.filter((s) => s.category === filter);
  const active = SAMPLES.find((s) => s.id === selectedId) ?? visible[0];

  const manifestJson = JSON.stringify(
    {
      schema_version: "1.0.0",
      id: active.id,
      title: active.title,
      server_label: "Local Workstation",
      video_path: `D:/Footage/${active.id}.mp4`,
      scenes: active.scenes.map((s) => ({ ...s, selected: true })),
      voice: { label: active.voice },
      export_settings: { resolution: active.resolution, encoder: active.encoder, audio_ducking: true },
    },
    null,
    2,
  );

  function downloadSample() {
    const blob = new Blob([manifestJson], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${active.id}.esproj`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-6xl px-6 pb-24 pt-28">
      <EditorialHeader
        eyebrow={t("DỰ ÁN // KHO MẪU .ESPROJ", "PROJECTS // .ESPROJ SHOWCASE")}
        title={t("Kho dự án mẫu", "Sample Projects")}
        description={t(
          "Kiểm tra cấu trúc manifest .esproj v1.0.0, danh sách scene cuts và tải về mở trực tiếp trong Erlang Shen Desktop Studio.",
          "Inspect .esproj v1.0.0 manifests, scene cuts, and download samples to open directly inside Erlang Shen Desktop Studio.",
        )}
        meta="SCHEMA v1.0.0"
      />

      <div className="mt-10 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`border px-4 py-2 font-mono-tech text-[11px] uppercase tracking-wider transition ${
              filter === f ? "border-white bg-white text-black font-bold" : "border-white/20 text-white/65 hover:border-white/60"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-3">
        {visible.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSelectedId(item.id)}
            className={`group flex flex-col overflow-hidden border text-left transition ${
              item.id === active.id ? "border-white bg-white/[0.04]" : "border-white/15 bg-[#050505] hover:border-white/40"
            }`}
          >
            <div className="relative aspect-[16/9] w-full overflow-hidden bg-black">
              <img
                src={item.img}
                alt={item.title}
                className="h-full w-full object-cover grayscale contrast-125 transition duration-500 group-hover:grayscale-0"
              />
              <span className="absolute right-2 bottom-2 bg-black/80 px-2 py-0.5 font-mono-tech text-[10px] text-white">
                {item.duration}
              </span>
            </div>
            <div className="space-y-1.5 p-4">
              <div className="font-mono-tech text-[10px] text-[#10b981]">{item.category}</div>
              <div className="font-eurostile text-sm font-bold uppercase text-white">{item.title}</div>
              <div className="font-mono-tech text-[10.5px] text-white/45">
                {item.resolution.toUpperCase()} · {item.encoder}
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Interactive .esproj Anatomy Inspector */}
      <section className="mt-12 grid gap-6 border border-white/25 bg-[#050505] p-7 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-mono-tech text-[10px] uppercase tracking-[0.22em] text-[#10b981]">
                .ESPROJ INSPECTOR
              </p>
              <h2 className="mt-1 font-eurostile-extended text-lg font-bold uppercase text-white">
                {active.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={downloadSample}
              className="inline-flex items-center gap-1.5 border border-white bg-white px-3.5 py-2 font-mono-tech text-[10.5px] font-bold uppercase text-black"
            >
              <Download className="h-3.5 w-3.5" />
              {t("Tải .esproj", "Download .esproj")}
            </button>
          </div>

          <div className="space-y-2">
            {active.scenes.map((s) => (
              <div key={s.index} className="flex items-center justify-between border border-white/15 bg-black px-4 py-3 text-xs">
                <div>
                  <span className="font-mono-tech text-[#10b981]">SCENE {String(s.index).padStart(2, "0")}</span>
                  <span className="ml-3 text-white/80">{s.summary}</span>
                </div>
                <span className="font-mono-tech text-[11px] text-white/45">
                  {(s.start_ms / 1000).toFixed(0)}s–{(s.end_ms / 1000).toFixed(0)}s
                </span>
              </div>
            ))}
          </div>
          <div className="font-mono-tech text-[11px] text-white/55">Voice profile: {active.voice}</div>
        </div>

        <pre className="overflow-x-auto border border-white/15 bg-black p-4 font-mono-tech text-[11px] leading-relaxed text-white/80 lg:col-span-6">
          {manifestJson}
        </pre>
      </section>
    </div>
  );
}
