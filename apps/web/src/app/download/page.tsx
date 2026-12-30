"use client";

import { useEffect, useState } from "react";
import type { ReleaseItem } from "@erlangshen/contracts";
import { Download, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";

export default function DownloadPage() {
  const [releases, setReleases] = useState<ReleaseItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getReleases()
      .then((res) => setReleases(res.items))
      .catch((err) => setError(err instanceof Error ? err.message : "Backend offline"));
  }, []);

  const latest = releases.find((r) => r.is_latest) ?? releases[0];

  return (
    <div className="mx-auto max-w-5xl px-6 py-20">
      <p className="font-mono-tech text-xs uppercase tracking-[0.25em] text-amber-300">Desktop Studio · Tauri v2</p>
      <h1 className="mt-2 font-display-cinema text-4xl font-bold text-white">Tải xuống Erlang Shen Desktop</h1>
      <p className="mt-3 max-w-2xl text-sm text-zinc-400">
        Ứng dụng bản địa viết bằng Tauri v2 (Rust + React), tích hợp tự động cập nhật ký số minisign và chạy xử lý video local-first.
      </p>

      {error && (
        <div className="mt-6 rounded-xl border border-red-400/30 bg-red-500/10 p-4 text-xs text-red-200">
          Không thể tải danh sách bản phát hành từ API Gateway ({error}). Hãy khởi chạy backend tại cổng 8080.
        </div>
      )}

      {latest && (
        <div className="mt-10 rounded-2xl border border-white/15 bg-[#101015] p-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="rounded-full bg-amber-300/15 px-3 py-1 font-mono-tech text-xs text-amber-300">
                {latest.version} · {latest.channel.toUpperCase()}
              </span>
              <h2 className="mt-3 text-xl font-bold text-white">{latest.title}</h2>
            </div>
            <span className="font-mono-tech text-xs text-zinc-500">
              {new Date(latest.released_at).toLocaleDateString("vi-VN")}
            </span>
          </div>

          <pre className="mt-4 whitespace-pre-wrap rounded-xl border border-white/10 bg-black/40 p-4 font-mono-tech text-xs text-zinc-300">
            {latest.release_notes}
          </pre>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {latest.artifacts.map((art) => (
              <div key={art.filename} className="rounded-xl border border-white/10 bg-black/40 p-5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold uppercase text-white">
                    {art.platform} ({art.arch})
                  </span>
                  <span className="font-mono-tech text-xs text-zinc-400">{art.size_label}</span>
                </div>
                <p className="mt-1 font-mono-tech text-xs text-zinc-400">{art.filename}</p>
                <div className="mt-3 flex items-center gap-1.5 font-mono-tech text-[11px] text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">SHA256: {art.sha256}</span>
                </div>
                <p className="mt-2 font-mono-tech text-[11px] text-zinc-500">{art.verify_cmd}</p>
                <a
                  href={art.download_url}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-300 px-4 py-2 text-xs font-semibold text-black transition hover:bg-amber-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  Tải bộ cài
                </a>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
