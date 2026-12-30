"use client";

import { useEffect, useState } from "react";
import type { ReleaseItem } from "@erlangshen/contracts";
import { api } from "@/lib/api";

export default function UpdatesPage() {
  const [releases, setReleases] = useState<ReleaseItem[]>([]);

  useEffect(() => {
    api.getReleases().then((res) => setReleases(res.items)).catch(() => {});
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-6 py-20">
      <p className="font-mono-tech text-xs uppercase tracking-[0.25em] text-amber-300">Changelog</p>
      <h1 className="mt-2 font-display-cinema text-4xl font-bold text-white">Lịch sử cập nhật Erlang Shen</h1>

      <div className="mt-10 space-y-6">
        {releases.map((rel) => (
          <article key={rel.id} className="rounded-2xl border border-white/10 bg-[#101015] p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-amber-300/15 px-3 py-0.5 font-mono-tech text-xs text-amber-300">
                  {rel.version}
                </span>
                <h2 className="text-lg font-semibold text-white">{rel.title}</h2>
              </div>
              <span className="font-mono-tech text-xs text-zinc-500">
                {new Date(rel.released_at).toLocaleDateString("vi-VN")}
              </span>
            </div>
            <pre className="mt-4 whitespace-pre-wrap font-mono-tech text-xs leading-relaxed text-zinc-300">
              {rel.release_notes}
            </pre>
          </article>
        ))}
      </div>
    </div>
  );
}
