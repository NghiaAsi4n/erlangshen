"use client";

import Link from "next/link";
import { EditorialHeader } from "@/components/EditorialHeader";
import { useLang } from "@/lib/i18n";

export default function AboutPage() {
  const { t } = useLang();

  const milestones = [
    {
      phase: "PHASE 01",
      date: "2025 Q4",
      title: t("Local Media Engine & FFmpeg Pipeline", "Local Media Engine & FFmpeg Pipeline"),
      desc: t(
        "Engine FastAPI loopback (:18920) đọc luồng ffprobe, phát hiện cắt cảnh scdet, trích xuất thumbnail và xuất MP4 cục bộ.",
        "FastAPI loopback engine (:18920) performing ffprobe stream analysis, scdet scene boundary detection, thumbnail extraction, and local MP4 concat rendering.",
      ),
    },
    {
      phase: "PHASE 02",
      date: "2026 Q1",
      title: t("Control Plane Microservices", "Microservices Control Plane"),
      desc: t(
        "Hệ thống microservice Hono phân tán (API Gateway, Auth Google Sign-In & desktop_flow, License HWID, Catalog và AI Gateway).",
        "Distributed Hono microservices (API Gateway, Auth with Google Sign-In & desktop_flow pairing, License HWID enforcement, Catalog & AI Gateway).",
      ),
    },
    {
      phase: "PHASE 03",
      date: "2026 Q2–Q3",
      title: t("Tauri v2 AI Director Studio", "Tauri v2 AI Director Studio"),
      desc: t(
        "Không gian dựng phim desktop theo phong cách chat-first với Studio Panel tách cảnh/kịch bản/giọng đọc/timeline và lưu .esproj cục bộ.",
        "Chat-first desktop workspace with split-view Scenes/Script/Voice/Timeline Studio Panel, local .esproj persistence, and native file dialogs.",
      ),
    },
    {
      phase: "PHASE 04",
      date: "2026 Q4 — NOW",
      title: t("Phát hành tích hợp v0.1.0", "v0.1.0 Integrated Release"),
      desc: t(
        "Nhập YouTube URL (yt-dlp), sinh kịch bản Gemini/OpenAI, giọng đọc Vbee & Edge-TTS, thanh toán VietQR và stream tiến độ export SSE.",
        "YouTube metadata ingest (yt-dlp), Gemini/OpenAI scripting, Vbee & Edge-TTS narration, VietQR checkout orders, and SSE export progress streaming.",
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-[#f2f2ee] pb-24 pt-28 text-black selection:bg-black selection:text-white">
      <div className="mx-auto max-w-6xl px-6">
        <EditorialHeader
          light
          eyebrow={t("GIỚI THIỆU // TRIẾT LÝ LOCAL-FIRST", "ABOUT // LOCAL-FIRST MANIFESTO")}
          title={t("Kiến trúc dựng phim ưu tiên máy trạm", "Workstation-First Film Architecture")}
          description={t(
            "Mọi thước phim đều đã chứa đựng câu chuyện của nó. Erlang Shen tách cảnh, viết kịch bản và lồng tiếng mà không buộc bạn tải hàng chục gigabyte video gốc lên đám mây.",
            "Every film already holds its story. Erlang Shen detects scenes, scripts narration, and mixes audio without uploading gigabytes of raw footage to the cloud.",
          )}
          meta="RELEASE v0.1.0"
        />

        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {[
            {
              title: t("Không upload video gốc", "Zero Raw Footage Uploads"),
              body: t(
                "Tệp nguồn MP4/MOV/MKV ở lại trên NVMe của bạn. Chỉ có metadata cảnh và văn bản kịch bản mới gửi qua AI Gateway khi bạn yêu cầu.",
                "Your MP4/MOV/MKV files stay on local NVMe storage. Only scene metadata and script text travel through AI Gateway when requested.",
              ),
            },
            {
              title: t("Định dạng dự án mở (.esproj)", "Open Project Format (.esproj)"),
              body: t(
                "Mỗi dự án là một file JSON chuẩn hóa có mã băm SHA-256 checksum — dễ sao lưu, kiểm tra version bằng Git và chia sẻ giữa các máy trạm.",
                "Every project is a deterministic JSON manifest with a SHA-256 checksum — easy to back up, diff in Git, and move between workstations.",
              ),
            },
            {
              title: t("Một phiên bản, minh bạch số liệu", "One Version, Honest Telemetry"),
              body: t(
                "Toàn bộ web, API gateway, desktop shell và local engine đồng nhất theo phiên bản v0.1.0 với test tự động Vitest và Pytest.",
                "Web, API gateway, desktop shell, and local engine stay aligned on v0.1.0 with automated Vitest and Pytest suites.",
              ),
            },
          ].map((item) => (
            <div key={item.title} className="border border-black/20 bg-white/60 p-7">
              <h2 className="font-eurostile text-base font-bold uppercase tracking-[0.06em]">{item.title}</h2>
              <p className="mt-3 text-sm leading-relaxed text-black/70">{item.body}</p>
            </div>
          ))}
        </div>

        <section className="mt-16">
          <h2 className="mb-6 font-eurostile-extended text-xl font-bold uppercase tracking-[0.06em]">
            {t("Lộ trình kiến trúc", "Architecture Milestones")}
          </h2>
          <div className="grid gap-5 md:grid-cols-2">
            {milestones.map((m) => (
              <div key={m.phase} className="border border-black/20 bg-white/60 p-6">
                <div className="flex items-center justify-between font-mono-tech text-[11px] text-black/55">
                  <span>{m.phase}</span>
                  <span>{m.date}</span>
                </div>
                <h3 className="mt-2 font-eurostile text-base font-bold uppercase">{m.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-black/70">{m.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <div className="mt-14 flex flex-wrap gap-4">
          <Link
            href="/download"
            className="border border-black bg-black px-6 py-3 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-white"
          >
            {t("Tải Desktop Studio", "Download Desktop Studio")}
          </Link>
          <Link
            href="/developers"
            className="border border-black px-6 py-3 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-black hover:bg-black hover:text-white"
          >
            {t("Kiến trúc kỹ thuật", "Developer Architecture")}
          </Link>
        </div>
      </div>
    </div>
  );
}
