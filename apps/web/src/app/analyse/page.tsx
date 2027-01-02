"use client";

import { useState } from "react";
import { EditorialHeader } from "@/components/EditorialHeader";
import { useLang } from "@/lib/i18n";

const STAGES = [
  {
    code: "01",
    name: "LOCAL INGESTION",
    engine: "ffprobe + yt-dlp",
    summaryVi: "Đọc metadata luồng hình/tiếng trực tiếp trên ổ cứng cục bộ (MP4, MOV, MKV) hoặc trích xuất thông tin và chapter từ URL YouTube mà không upload video gốc.",
    summaryEn: "Reads picture and sound metadata straight from your disk (MP4, MOV, MKV), or details and chapters from a YouTube URL, without uploading the source video.",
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
    summaryVi: "Tách cảnh chính xác theo ngưỡng thay đổi điểm ảnh tùy chỉnh (0.05–0.95), trích xuất thumbnail từng cảnh để rà soát nhanh trên Studio Panel.",
    summaryEn: "Finds cuts by an adjustable pixel-change threshold (0.05–0.95) and shows a thumbnail of every scene in the Studio Panel for a quick review.",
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
    engine: "SRT/Faster-Whisper + Gemini / DeepSeek / OpenAI",
    summaryVi: "Nhập phụ đề .srt/.vtt hoặc nhận dạng giọng nói local bằng Faster-Whisper. Sau đó AI Gateway viết kịch bản narration theo tone và preset pacing.",
    summaryEn: "Imports .srt/.vtt subtitles or recognises speech on your computer with Faster-Whisper. The AI Gateway then writes the narration in the chosen tone and pacing preset.",
    output: "ScriptLine[{ scene_index, narration }] + credits_used",
    metrics: [
      { k: "LLM Providers", v: "Gemini · DeepSeek · OpenAI" },
      { k: "Quota Gate", v: "license-service /internal/quota" },
      { k: "Endpoint", v: "POST /api/v1/ai/script/generate" },
    ],
  },
  {
    code: "04",
    name: "VOICE GEN",
    engine: "Vbee Neural TTS + Edge-TTS",
    summaryVi: "Chuyển kịch bản thành lời bình tự nhiên với điều chỉnh tốc độ (0.5x–2.0x). Tự động kiểm tra quyền gói Pro/Ultra cho Vbee qua license-service.",
    summaryEn: "Turns the script into natural narration at an adjustable speed (0.5x–2.0x). Vbee voices are checked against your Pro/Ultra plan by license-service.",
    output: "{ provider, audio_data_url, estimated_duration_ms } + credits_used",
    metrics: [
      { k: "Providers", v: "Vbee · Edge-TTS" },
      { k: "Playback", v: "Inline MP3 preview" },
      { k: "Endpoint", v: "POST /api/v1/ai/voice/synthesize" },
    ],
  },
  {
    code: "05",
    name: "TIMELINE & EXPORT",
    engine: "FFmpeg filter_complex + SSE progress",
    summaryVi: "Ghép nối các clip đã chọn theo thứ tự, scale đúng chuẩn 720p/1080p/4K, trộn âm thanh gốc + narration có audio ducking và phát tiến độ render trực tiếp qua SSE.",
    summaryEn: "Joins the selected clips in order, scales them to 720p/1080p/4K, mixes the original sound with the narration using audio ducking, and streams render progress over SSE.",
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
          <p className="text-sm leading-relaxed text-white/70">{t(current.summaryVi, current.summaryEn)}</p>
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
          {t("Quy trình thủ công vs Erlang Shen Pipeline", "Manual editing vs Erlang Shen Pipeline")}
        </h2>
        <div className="overflow-x-auto border border-white/20">
          <table className="w-full min-w-[600px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/20 bg-white/[0.04] font-eurostile uppercase tracking-[0.16em]">
                <th className="p-4">{t("Công đoạn", "Step")}</th>
                <th className="p-4">{t("Dựng thủ công", "By hand")}</th>
                <th className="p-4">Erlang Shen Local Pipeline</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              <tr>
                <td className="p-4 font-semibold text-white">{t("Phân tích điểm cắt cảnh", "Finding the cuts")}</td>
                <td className="p-4 text-white/55">{t("Tua tay và đặt marker từng shot", "Scrub and mark every shot")}</td>
                <td className="p-4 font-mono-tech text-[#10b981]">{t("Tự động qua ngưỡng thay đổi cảnh của FFmpeg", "Automatic, by FFmpeg scene threshold")}</td>
              </tr>
              <tr>
                <td className="p-4 font-semibold text-white">{t("Soạn kịch bản tóm tắt", "Writing the script")}</td>
                <td className="p-4 text-white/55">{t("Viết tay theo từng mốc thời gian", "Written by hand against timecodes")}</td>
                <td className="p-4 font-mono-tech text-[#10b981]">{t("AI viết kịch bản gắn với từng cảnh", "AI narration tied to each scene")}</td>
              </tr>
              <tr>
                <td className="p-4 font-semibold text-white">{t("Lồng tiếng & trộn âm", "Voiceover & mixing")}</td>
                <td className="p-4 text-white/55">{t("Xuất tool ngoài rồi kéo lại NLE", "Export to another tool, then re-import")}</td>
                <td className="p-4 font-mono-tech text-[#10b981]">Vbee/Edge-TTS + FFmpeg amix ducking</td>
              </tr>
              <tr>
                <td className="p-4 font-semibold text-white">{t("Lưu trữ phiên làm việc", "Saving your work")}</td>
                <td className="p-4 text-white/55">{t("File project độc quyền nặng nề", "Heavy proprietary project files")}</td>
                <td className="p-4 font-mono-tech text-[#10b981]">{t("File .esproj dạng JSON mở", "Open JSON .esproj files")}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
