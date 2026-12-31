"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ReleaseItem } from "@erlangshen/contracts";
import { Download, ShieldCheck, Terminal } from "lucide-react";
import { EditorialHeader } from "@/components/EditorialHeader";
import { api } from "@/lib/api";
import { useLang } from "@/lib/i18n";

export default function DownloadPage() {
  const { lang, t } = useLang();
  const [releases, setReleases] = useState<ReleaseItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getReleases()
      .then((res) => setReleases(res.items))
      .catch((err) => setError(err instanceof Error ? err.message : "Backend offline"));
  }, []);

  const latest = releases.find((r) => r.is_latest) ?? releases[0];
  const hasLinux = Boolean(latest?.artifacts.some((a) => a.platform === "linux"));

  return (
    <div className="mx-auto max-w-6xl px-6 pb-24 pt-28">
      <EditorialHeader
        eyebrow={t("TẢI XUỐNG // TAURI v2 DESKTOP", "DOWNLOAD // TAURI v2 DESKTOP")}
        title="Erlang Shen Desktop"
        description={t(
          "Ứng dụng bản địa Tauri v2 (Rust + React), tích hợp Local Engine FFmpeg, nhập YouTube URL, tách cảnh và xuất MP4 trực tiếp trên máy trạm của bạn.",
          "Native Tauri v2 desktop studio (Rust + React) with built-in FFmpeg local engine, YouTube URL ingest, scene breakdown, and local MP4 export.",
        )}
        meta={latest ? `${latest.version} · ${latest.channel.toUpperCase()}` : t("CHƯA PHÁT HÀNH", "NOT RELEASED YET")}
      />

      {error && (
        <div className="mt-8 border border-white/25 bg-white/[0.03] p-4 font-mono-tech text-xs text-white/75">
          {t(
            `Không thể tải release feed từ API Gateway (${error}). Vui lòng kiểm tra backend tại cổng 8080 hoặc xem hướng dẫn build từ source bên dưới.`,
            `Could not fetch release feed from API Gateway (${error}). Check backend port 8080 or build from source below.`,
          )}
        </div>
      )}

      {/* Platform Grid */}
      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {(["windows", "macos", "linux"] as const).map((os) => {
          const art = latest?.artifacts.find((a) => a.platform === os);
          const meta =
            os === "windows"
              ? {
                  title: "Windows",
                  req: t("Windows 10 / 11 (64-bit). Khuyến nghị ≥ 8 GB RAM.", "Windows 10 / 11 (64-bit). 8 GB RAM recommended."),
                  badge: "NSIS .EXE",
                }
              : os === "macos"
                ? {
                    title: "macOS",
                    req: t("macOS 12 Monterey trở lên (Apple Silicon ARM64).", "macOS 12 Monterey or later (Apple Silicon ARM64)."),
                    badge: "DMG",
                  }
                : {
                    title: "Linux",
                    req: t("Ubuntu 22.04+ (.deb / AppImage). Dự kiến lộ trình RM-04.", "Ubuntu 22.04+ (.deb / AppImage). Planned in RM-04."),
                    badge: "COMING SOON",
                  };

          return (
            <div key={os} className="flex flex-col justify-between border border-white/20 bg-[#050505] p-6">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-eurostile-extended text-lg font-bold uppercase text-white">{meta.title}</span>
                  <span className="border border-white/20 px-2 py-0.5 font-mono-tech text-[10px] text-white/65">
                    {art ? `${art.arch.toUpperCase()} · ${art.size_label}` : meta.badge}
                  </span>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-white/60">{meta.req}</p>

                {art && (
                  <div className="mt-4 space-y-2 border-t border-white/10 pt-3 font-mono-tech text-[10.5px]">
                    <div className="truncate text-white/75">{art.filename}</div>
                    <div className="flex items-center gap-1.5 text-[#10b981]">
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">SHA256: {art.sha256}</span>
                    </div>
                    <div className="overflow-x-auto border border-white/10 bg-black p-2 text-white/50">
                      {art.verify_cmd}
                    </div>
                  </div>
                )}
              </div>

              {art ? (
                <a
                  href={art.download_url}
                  className="mt-6 inline-flex h-10 items-center justify-center gap-2 border border-white bg-white font-eurostile text-xs font-bold uppercase tracking-[0.18em] text-black transition hover:bg-neutral-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  {t("Tải về", "Download")}
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="mt-6 inline-flex h-10 items-center justify-center border border-white/15 font-mono-tech text-[11px] uppercase tracking-[0.15em] text-white/35"
                >
                  {os === "linux" && !hasLinux ? t("Đang phát triển (RM-04)", "In progress (RM-04)") : t("Chưa có artifact", "No artifact")}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Release Notes */}
      {latest && (
        <section className="mt-12 border border-white/20 bg-[#050505] p-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-4">
            <h2 className="font-eurostile text-base font-bold uppercase tracking-[0.1em] text-white">
              {latest.title}
            </h2>
            <span className="font-mono-tech text-xs text-white/50">
              {new Date(latest.released_at).toLocaleDateString(lang === "vi" ? "vi-VN" : "en-US")}
            </span>
          </div>
          <pre className="mt-4 whitespace-pre-wrap font-mono-tech text-xs leading-relaxed text-white/75">
            {latest.release_notes}
          </pre>
        </section>
      )}

      {/* Local Build Instructions */}
      <section className="mt-10 border border-white/20 bg-[#050505] p-7">
        <div className="flex items-center gap-2 font-mono-tech text-[11px] uppercase tracking-[0.2em] text-[#10b981]">
          <Terminal className="h-3.5 w-3.5" />
          <span>{t("BUILD TỪ MÃ NGUỒN // CLI & LOCAL ENGINE", "BUILD FROM SOURCE // CLI & LOCAL ENGINE")}</span>
        </div>
        <pre className="mt-4 overflow-x-auto border border-white/15 bg-black p-4 font-mono-tech text-xs leading-relaxed text-white/80">{`# 1. Start local media engine (FFmpeg + yt-dlp + .esproj)
cd apps/local-engine
python cli.py serve --host 127.0.0.1 --port 18920

# 2. Launch or build Desktop Studio
npm run dev:desktop
npm run tauri:build --workspace=@erlangshen/desktop`}</pre>
        <div className="mt-4 flex flex-wrap gap-4 text-xs">
          <Link href="/developers" className="text-white underline underline-offset-4 hover:text-white/80">
            {t("Xem tài liệu Nhà phát triển →", "Read Developer Platform docs →")}
          </Link>
          <Link href="/updates" className="text-white/65 underline underline-offset-4 hover:text-white">
            {t("Lịch sử cập nhật", "Changelog")}
          </Link>
        </div>
      </section>
    </div>
  );
}
