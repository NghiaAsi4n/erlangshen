"use client";

import { useState } from "react";
import { EditorialHeader } from "@/components/EditorialHeader";
import { useLang } from "@/lib/i18n";

const STAGES = [
  {
    code: "01",
    name: "LOCAL INGESTION",
    engine: "ffprobe + yt-dlp",
    summary: "Đọc metadata luồng hình/tiếng trực tiếp trên ổ cứng cục bộ (MP4, MOV, MKV) hoặc trích xuất thông tin và chapter từ URL YouTube mà không upload video gốc.",
    output: "{ duration_ms, streams[], chapters[], size_bytes }",
    metrics: [
      { k: "Upload Video", v: "0 MB" },
      { k: "Containers", v: "MP4 · MOV · MKV · WEBM" },
      { k: "Endpoint", v: "POST /projects/ingest" },
    ],
  },
  {
    code: "02",
    name: "SCENE BREAKDOWN",
    engine: "FFmpeg select='gt(scene,t)' + showinfo",
    summary: "Tách cảnh chính xác theo ngưỡng thay đổi điểm ảnh tùy chỉnh (0.05–0.95), trích xuất thumbnail MJPEG base64 theo timestamp để rà soát nhanh trên Studio Panel.",
    output: "scenes[{ index, start_ms, end_ms, summary }]",
    metrics: [
      { k: "Threshold", v: "0.05 – 0.95 tunable" },
      { k: "Thumbnails", v: "MJPEG pipe via FFmpeg" },
      { k: "Endpoint", v: "POST /projects/{id}/scenes" },
    ],
  },
  {
    code: "03",
    name: "ASR & SCRIPTING",
    engine: "SRT/Faster-Whisper + Gemini / OpenAI",
    summary: "Nhập phụ đề .srt/.vtt hoặc nhận dạng giọng nói local bằng Faster-Whisper (tùy chọn). Sau đó AI Gateway viết kịch bản narration theo tone và preset pacing.",
    output: "ScriptLine[{ scene_index, narration }] + credits_used",
    metrics: [
      { k: "LLM Providers", v: "Gemini · OpenAI · Offline Mock" },
      { k: "Quota Gate", v: "license-service /internal/quota" },
      { k: "Endpoint", v: "POST /api/v1/ai/script/generate" },
    ],
  },
  {
    code: "04",
    name: "VOICE GEN",
    engine: "Vbee Neural TTS + Edge-TTS",
    summary: "Chuyển kịch bản thành lời bình tự nhiên với điều chỉnh tốc độ (0.5x–2.0x). Tự động kiểm tra quyền gói Pro/Ultra cho Vbee qua license-service.",
    output: "{ mode, audio_url | audio_data_url, estimated_duration_ms }",
    metrics: [
      { k: "Providers", v: "Vbee · Edge-TTS · Mock" },
      { k: "Playback", v: "Inline MP3 preview" },
      { k: "Endpoint", v: "POST /api/v1/ai/voice/synthesize" },
    ],
  },
  {
    code: "05",
    name: "TIMELINE & EXPORT",
    engine: "FFmpeg filter_complex + SSE progress",
    summary: "Ghép nối các clip đã chọn theo thứ tự, scale đúng chuẩn 720p/1080p/4K, trộn nhạc nền + narration có audio ducking và phát tiến độ render trực tiếp qua SSE.",
    output: "text/event-stream -> { progress_pct, encoder, status }",
    metrics: [
      { k: "Encoders", v: "NVENC · VideoToolbox · QSV · x264" },
      { k: "Audio Mix", v: "amix + ducking (0.22 bg)" },
      { k: "Endpoint", v: "GET /jobs/{id}/stream" },
    ],
  },
];

export default function AnalysePage() {
  const { t } = useLang();
  const [activeIdx, setActiveIdx] = useState(0);
  const current = STAGES[activeIdx];

  return (
    <div className="mx-auto max-w-6xl px-6 pb-24 pt-28">
      <EditorialHeader
        eyebrow={t("ENGINE // QUY TRÌNH CỤC BỘ 5 BƯỚC", "ENGINE // 5-STAGE LOCAL PIPELINE")}
        title={t("Phân tích & Xử lý Video", "Video Analysis Engine")}
        description={t(
          "Khám phá luồng xử lý thật sự của Erlang Shen Local Engine (:18920) kết hợp AI Gateway (:8084) — từ ingest cục bộ đến stream tiến độ render SSE.",
          "Explore the real pipeline powering Erlang Shen Local Engine (:18920) and AI Gateway (:8084) — from local ingestion to SSE render progress.",
        )}
        meta="ENGINE v0.1.0"
      />

      {/* Interactive Stage Selector */}
      <div className="mt-12 grid gap-2 sm:grid-cols-5">
        {STAGES.map((st, idx) => (
          <button
            key={st.code}
            type="button"
            onClick={() => setActiveIdx(idx)}
            className={`border p-4 text-left transition ${
              idx === activeIdx
                ? "border-white bg-white text-black"
                : "border-white/20 bg-[#050505] text-white/70 hover:border-white/50"
            }`}
          >
            <div className="font-mono-tech text-[10px] opacity-60">{st.code}</div>
            <div className="mt-1 font-eurostile text-xs font-bold uppercase tracking-wider">{st.name}</div>
          </button>
        ))}
      </div>

      {/* Stage Details */}
      <section className="mt-6 grid gap-6 border border-white/25 bg-[#050505] p-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="font-mono-tech text-[11px] uppercase tracking-[0.22em] text-[#10b981]">
            STAGE {current.code} // {current.engine}
          </div>
          <h2 className="font-eurostile-extended text-2xl font-bold uppercase text-white">{current.name}</h2>
          <p className="text-sm leading-relaxed text-white/70">{current.summary}</p>
          <div className="border border-white/15 bg-black p-4 font-mono-tech text-xs text-[#10b981]">
            OUTPUT: {current.output}
          </div>
        </div>

        <div className="space-y-3 lg:col-span-5">
          {current.metrics.map((m) => (
            <div key={m.k} className="flex items-center justify-between border border-white/15 bg-black px-4 py-3 font-mono-tech text-xs">
              <span className="text-white/50 uppercase">{m.k}</span>
              <span className="text-right text-white">{m.v}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Honest Comparison Table */}
      <section className="mt-16">
        <h2 className="mb-5 font-eurostile-extended text-xl font-bold uppercase text-white">
          Quy trình thủ công vs Erlang Shen Pipeline
        </h2>
        <div className="overflow-x-auto border border-white/20">
          <table className="w-full min-w-[600px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/20 bg-white/[0.04] font-eurostile uppercase tracking-[0.16em]">
                <th className="p-4">Công đoạn</th>
                <th className="p-4">Dựng thủ công</th>
                <th className="p-4">Erlang Shen Local Pipeline</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              <tr>
                <td className="p-4 font-semibold text-white">Phân tích điểm cắt cảnh</td>
                <td className="p-4 text-white/55">Tua tay và đặt marker từng shot</td>
                <td className="p-4 font-mono-tech text-[#10b981]">Tự động qua FFmpeg scdet threshold</td>
              </tr>
              <tr>
                <td className="p-4 font-semibold text-white">Soạn kịch bản tóm tắt</td>
                <td className="p-4 text-white/55">Viết tay theo từng mốc thời gian</td>
                <td className="p-4 font-mono-tech text-[#10b981]">AI sinh kịch bản gắn trực tiếp scene_index</td>
              </tr>
              <tr>
                <td className="p-4 font-semibold text-white">Lồng tiếng &amp; trộn âm</td>
                <td className="p-4 text-white/55">Xuất tool ngoài rồi kéo lại NLE</td>
                <td className="p-4 font-mono-tech text-[#10b981]">Vbee/Edge-TTS + FFmpeg amix ducking</td>
              </tr>
              <tr>
                <td className="p-4 font-semibold text-white">Lưu trữ phiên làm việc</td>
                <td className="p-4 text-white/55">File project độc quyền nặng nề</td>
                <td className="p-4 font-mono-tech text-[#10b981]">Manifest .esproj JSON có SHA-256 checksum</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
