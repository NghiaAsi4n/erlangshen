"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";

export function Footer() {
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus(null);
    try {
      await api.submitFeedback({ category: "general", subject, message });
      setStatus("Đã gửi phản hồi thành công.");
      setSubject("");
      setMessage("");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Không thể gửi phản hồi.");
    }
  }

  return (
    <footer className="border-t border-white/20 bg-black py-16 text-sm text-white/60">
      <div className="mx-auto grid max-w-7xl gap-10 px-6 md:grid-cols-5 md:px-12">
        <div className="space-y-3 md:col-span-2">
          <div className="font-eurostile-extended text-base font-bold tracking-[0.24em] text-white">
            ERLANG SHEN
          </div>
          <p className="max-w-xs text-xs leading-relaxed text-white/55">
            From Video to Story, Powered by AI. Local-first film ingestion, scene breakdown, scripting and narration studio.
          </p>
        </div>

        <div className="space-y-2.5">
          <div className="font-eurostile text-[11px] font-semibold uppercase tracking-[0.2em] text-white">
            Product
          </div>
          <ul className="space-y-2 text-xs">
            <li><Link href="/download" className="hover:text-white">Download</Link></li>
            <li><Link href="/pricing" className="hover:text-white">Pricing</Link></li>
            <li><Link href="/portal" className="hover:text-white">Portal</Link></li>
          </ul>
        </div>

        <div className="space-y-2.5">
          <div className="font-eurostile text-[11px] font-semibold uppercase tracking-[0.2em] text-white">
            Resources
          </div>
          <ul className="space-y-2 text-xs">
            <li><Link href="/support" className="hover:text-white">Support</Link></li>
            <li><Link href="/updates" className="hover:text-white">Changelog</Link></li>
            <li>
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="text-white underline underline-offset-4 hover:text-white/80"
              >
                Báo lỗi &amp; Góp ý
              </button>
            </li>
          </ul>
        </div>

        <div className="space-y-2.5 text-xs">
          <div className="font-eurostile text-[11px] font-semibold uppercase tracking-[0.2em] text-white">
            Account
          </div>
          <ul className="space-y-2">
            <li><Link href="/login" className="hover:text-white">Sign in</Link></li>
            <li><Link href="/register" className="hover:text-white">Register</Link></li>
            <li><Link href="/desktop-auth" className="hover:text-white">Desktop Pairing</Link></li>
          </ul>
        </div>
      </div>

      <div className="mx-auto mt-12 flex max-w-7xl flex-wrap items-center justify-between gap-4 border-t border-white/15 px-6 pt-6 text-[11px] text-white/45 md:px-12">
        <span>Powered by Artificial Intelligence · Local-First Desktop Architecture</span>
        <span>© 2026 ERLANG SHEN. All rights reserved.</span>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md border border-white/25 bg-black p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-eurostile text-sm font-bold uppercase tracking-[0.15em] text-white">
                Báo lỗi &amp; Góp ý
              </h3>
              <button type="button" onClick={() => setOpen(false)} className="text-xs text-white/60 hover:text-white">
                Đóng
              </button>
            </div>
            <form onSubmit={onSubmit} className="space-y-3">
              <input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Tiêu đề"
                className="w-full border border-white/20 bg-black px-3 py-2 text-sm text-white outline-none focus:border-white"
              />
              <textarea
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Mô tả chi tiết lỗi hoặc đề xuất..."
                className="w-full border border-white/20 bg-black px-3 py-2 text-sm text-white outline-none focus:border-white"
              />
              {status && <p className="text-xs text-white">{status}</p>}
              <button
                type="submit"
                className="w-full border border-white bg-white py-2 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-black hover:bg-neutral-200"
              >
                Gửi phản hồi
              </button>
            </form>
          </div>
        </div>
      )}
    </footer>
  );
}
