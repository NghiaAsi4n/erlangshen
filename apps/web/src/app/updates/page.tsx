"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ReleaseItem } from "@erlangshen/contracts";
import { EditorialHeader } from "@/components/EditorialHeader";
import { api } from "@/lib/api";
import { useLang } from "@/lib/i18n";

export default function UpdatesPage() {
  const { lang, t } = useLang();
  const [releases, setReleases] = useState<ReleaseItem[]>([]);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    api
      .getReleases()
      .then((res) => setReleases(res.items))
      .catch(() => setOffline(true));
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-6 pb-24 pt-28">
      <EditorialHeader
        eyebrow={t("CẬP NHẬT // LỊCH SỬ PHIÊN BẢN", "UPDATES // CHANGELOG")}
        title={t("Lịch sử phát hành", "Release History")}
        description={t(
          "Ghi chú thay đổi chính thức của Erlang Shen Desktop Studio, API Gateway và Local Media Engine.",
          "Official release notes for Erlang Shen Desktop Studio, API Gateway, and Local Media Engine.",
        )}
        meta="RELEASE CHANNEL: STABLE"
      />

      {offline && (
        <div className="mt-8 border border-white/20 bg-[#050505] p-6">
          <div className="flex items-center justify-between">
            <span className="font-mono-tech text-xs text-[#10b981]">v0.1.0 · BASELINE</span>
            <span className="font-mono-tech text-[11px] text-white/45">OFFLINE FALLBACK</span>
          </div>
          <p className="mt-3 text-sm text-white/75">
            Local-first video ingestion, YouTube metadata probe (yt-dlp), FFmpeg scene detection, Gemini/OpenAI scripting, Vbee/Edge-TTS synthesis, VietQR checkout orders, deterministic .esproj manifests, and SSE export progress.
          </p>
        </div>
      )}

      <div className="mt-10 space-y-6">
        {releases.map((rel) => (
          <article key={rel.id} className="border border-white/20 bg-[#050505] p-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-4">
              <div className="flex items-center gap-3">
                <span className="border border-[#10b981]/50 bg-[#10b981]/10 px-2.5 py-0.5 font-mono-tech text-xs text-[#10b981]">
                  {rel.version}
                </span>
                <h2 className="font-eurostile text-lg font-semibold uppercase text-white">{rel.title}</h2>
              </div>
              <span className="font-mono-tech text-xs text-white/50">
                {new Date(rel.released_at).toLocaleDateString(lang === "vi" ? "vi-VN" : "en-US")}
              </span>
            </div>
            <pre className="mt-4 whitespace-pre-wrap font-mono-tech text-xs leading-relaxed text-white/75">
              {rel.release_notes}
            </pre>
          </article>
        ))}
      </div>

      <div className="mt-10 flex flex-wrap gap-6 text-xs">
        <Link href="/roadmap" className="text-white underline underline-offset-4">
          {t("Xem lộ trình phát triển (Roadmap) →", "See the roadmap →")}
        </Link>
        <Link href="/download" className="text-white/65 underline underline-offset-4 hover:text-white">
          {t("Tải bản mới nhất", "Get the latest version")}
        </Link>
      </div>
    </div>
  );
}
