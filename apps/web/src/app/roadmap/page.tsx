"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import type { RoadmapItem } from "@erlangshen/contracts";
import { EditorialHeader } from "@/components/EditorialHeader";
import { api } from "@/lib/api";
import { useLang } from "@/lib/i18n";

const FALLBACK_ROADMAP: RoadmapItem[] = [
  {
    id: "rm_01",
    code: "RM-01",
    quarter: "Q1 2027",
    title: "Multi-Track Timeline & Audio Ducking",
    summary: "Synchronize video cuts, original soundtrack, Vbee narration, and SFX across parallel tracks with automatic ducking.",
    status: "in_progress",
    progress_pct: 68,
    votes: 142,
    tags: ["Timeline", "FFmpeg", "Audio"],
  },
  {
    id: "rm_02",
    code: "RM-02",
    quarter: "Q1 2027",
    title: "4K 60fps Hardware Export (NVENC / VideoToolbox)",
    summary: "GPU-accelerated H.264/H.265 local rendering with automatic CPU fallback and real-time SSE progress streaming.",
    status: "in_progress",
    progress_pct: 55,
    votes: 128,
    tags: ["GPU", "Export", "Desktop"],
  },
  {
    id: "rm_03",
    code: "RM-03",
    quarter: "Q2 2027",
    title: "Local WhisperX Word-Level Alignment",
    summary: "On-device speech indexing with speaker diarization and frame-accurate subtitle burn-in (.srt / .ass).",
    status: "planned",
    progress_pct: 32,
    votes: 96,
    tags: ["ASR", "Local-First"],
  },
  {
    id: "rm_04",
    code: "RM-04",
    quarter: "Q2 2027",
    title: "Linux Desktop Builds (.deb & AppImage)",
    summary: "Signed Ubuntu 22.04+ and Arch Linux builds with VA-API acceleration and auto-update support.",
    status: "planned",
    progress_pct: 24,
    votes: 84,
    tags: ["Linux", "Tauri v2"],
  },
];

export default function RoadmapPage() {
  const { t } = useLang();
  const [items, setItems] = useState<RoadmapItem[]>(FALLBACK_ROADMAP);
  const [votedIds, setVotedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    api
      .getRoadmap()
      .then((res) => {
        if (res.items?.length) setItems(res.items);
      })
      .catch(() => {});
  }, []);

  async function vote(id: string) {
    if (votedIds.has(id)) return;
    setVotedIds((prev) => new Set(prev).add(id));
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, votes: it.votes + 1 } : it)));
    try {
      const res = await api.voteRoadmap(id);
      setItems((prev) => prev.map((it) => (it.id === id ? res.item : it)));
    } catch {
      // keep optimistic state in offline preview
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-6 pb-24 pt-28">
      <EditorialHeader
        eyebrow={t("CẬP NHẬT // LỘ TRÌNH CÔNG KHAI", "UPDATES // PUBLIC ROADMAP")}
        title={t("Lộ trình phát triển", "Public Roadmap")}
        description={t(
          "Bình chọn các hạng mục ưu tiên cho Erlang Shen Desktop Studio & Local Engine. Dữ liệu đồng bộ trực tiếp từ catalog-service.",
          "Vote on upcoming priorities for Erlang Shen Desktop Studio & Local Engine. Synced live with catalog-service.",
        )}
        meta="2027 CYCLE"
      />

      <div className="mt-12 grid gap-5 md:grid-cols-2">
        {items.map((item) => {
          const voted = votedIds.has(item.id);
          return (
            <div key={item.id} className="flex flex-col justify-between border border-white/20 bg-[#050505] p-6">
              <div>
                <div className="flex items-center justify-between gap-2 font-mono-tech text-[10.5px]">
                  <span className="text-[#10b981]">
                    {item.code} · {item.quarter}
                  </span>
                  <span className="border border-white/15 px-2 py-0.5 uppercase text-white/60">
                    {item.status.replace("_", " ")}
                  </span>
                </div>
                <h2 className="mt-3 font-eurostile text-lg font-bold uppercase text-white">{item.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-white/65">{item.summary}</p>
                <div className="mt-4 flex flex-wrap gap-1.5 font-mono-tech text-[10px]">
                  {item.tags.map((tag) => (
                    <span key={tag} className="border border-white/15 px-2 py-0.5 text-white/55">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-6 space-y-3 border-t border-white/10 pt-4">
                <div className="flex items-center justify-between font-mono-tech text-[10.5px] text-white/50">
                  <span>Progress</span>
                  <span>{item.progress_pct}%</span>
                </div>
                <div className="h-1.5 w-full bg-white/10">
                  <div className="h-full bg-[#10b981]" style={{ width: `${item.progress_pct}%` }} />
                </div>
                <button
                  type="button"
                  onClick={() => vote(item.id)}
                  disabled={voted}
                  className={`inline-flex items-center gap-2 border px-4 py-2 font-mono-tech text-xs transition ${
                    voted
                      ? "border-[#10b981] bg-[#10b981]/15 text-[#10b981]"
                      : "border-white/25 text-white hover:border-white hover:bg-white hover:text-black"
                  }`}
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                  {voted ? "Đã vote" : "Upvote"} ({item.votes})
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
