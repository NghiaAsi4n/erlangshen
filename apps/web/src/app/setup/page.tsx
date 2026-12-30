"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { WorkspaceMode } from "@erlangshen/contracts";
import { api, updateStoredUser } from "@/lib/api";

export default function SetupPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [mode, setMode] = useState<WorkspaceMode>("personal");
  const [availMsg, setAvailMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function checkName(val: string) {
    setUsername(val);
    if (val.trim().length < 3) {
      setAvailMsg(null);
      return;
    }
    try {
      const res = await api.checkUsername(val);
      setAvailMsg(res.available ? "Tên người dùng khả dụng" : "Tên người dùng đã tồn tại");
    } catch {
      setAvailMsg(null);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.completeSetup({
        user_name: username.trim(),
        display_name: displayName.trim() || username.trim(),
        workspace_mode: mode,
      });
      updateStoredUser(res.user);
      router.push("/portal");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể hoàn tất thiết lập");
    }
  }

  return (
    <div className="mx-auto max-w-md px-6 py-24">
      <div className="rounded-2xl border border-white/10 bg-[#101015] p-8">
        <h1 className="font-display-cinema text-2xl font-bold text-white">Thiết lập Studio Workspace</h1>
        <p className="mt-1 text-xs text-zinc-400">Hoàn tất hồ sơ trước khi kết nối Erlang Shen Desktop</p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Username</label>
            <input
              required
              minLength={3}
              value={username}
              onChange={(e) => checkName(e.target.value)}
              placeholder="director_name"
              className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white"
            />
            {availMsg && <p className="mt-1 text-[11px] text-amber-300">{availMsg}</p>}
          </div>

          <div>
            <label className="mb-1 block text-xs text-zinc-400">Tên hiển thị</label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Tên studio hoặc đạo diễn"
              className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            {(["personal", "team"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-xl border p-3 text-xs font-semibold uppercase ${
                  mode === m
                    ? "border-amber-300 bg-amber-400/15 text-amber-200"
                    : "border-white/10 bg-black/40 text-zinc-400"
                }`}
              >
                {m === "personal" ? "Personal Studio" : "Team Studio"}
              </button>
            ))}
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}
          <button type="submit" className="w-full rounded-lg bg-amber-300 py-2.5 text-xs font-semibold text-black">
            Hoàn tất thiết lập
          </button>
        </form>
      </div>
    </div>
  );
}
