"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { WorkspaceMode } from "@erlangshen/contracts";
import { api, safeNextPath, updateStoredUser } from "@/lib/api";
import { useLang } from "@/lib/i18n";

function SetupForm() {
  const router = useRouter();
  const { t } = useLang();
  const nextPath = safeNextPath(useSearchParams().get("next"));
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
      setAvailMsg(res.available ? t("Tên người dùng khả dụng", "Username is available") : t("Tên người dùng đã tồn tại", "Username is taken"));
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
      router.push(nextPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Không thể hoàn tất thiết lập", "Could not finish setup"));
    }
  }

  return (
    <div className="mx-auto flex min-h-[82vh] max-w-md items-center px-6 pb-20 pt-28">
      <div className="w-full border border-white/25 bg-[#050505] p-8">
        <p className="font-mono-tech text-[10px] uppercase tracking-[0.26em] text-[#10b981]">ONBOARDING // SETUP</p>
        <h1 className="mt-2 font-eurostile-extended text-2xl font-bold uppercase text-white">Studio Workspace</h1>
        <p className="mt-2 text-xs text-white/55">{t("Hoàn tất hồ sơ trước khi kết nối Erlang Shen Desktop.", "Complete your profile before connecting Erlang Shen Desktop.")}</p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block font-mono-tech text-[10px] uppercase text-white/55">Username</label>
            <input
              required
              minLength={3}
              value={username}
              onChange={(e) => checkName(e.target.value)}
              placeholder="director_name"
              className="w-full border border-white/20 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-white"
            />
            {availMsg && <p className="mt-1 font-mono-tech text-[11px] text-[#10b981]">{availMsg}</p>}
          </div>

          <div>
            <label className="mb-1 block font-mono-tech text-[10px] uppercase text-white/55">{t("Tên hiển thị", "Display name")}</label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t("Tên studio hoặc đạo diễn", "Studio or director name")}
              className="w-full border border-white/20 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            {(["personal", "team"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`border p-3 font-eurostile text-xs font-semibold uppercase tracking-wider ${
                  mode === m ? "border-white bg-white text-black" : "border-white/20 bg-black text-white/60"
                }`}
              >
                {m === "personal" ? "Personal" : "Team Studio"}
              </button>
            ))}
          </div>

          {error && <p className="border border-red-400/35 bg-red-500/10 p-2.5 text-xs text-red-200">{error}</p>}
          <button
            type="submit"
            className="w-full border border-white bg-white py-3 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-black hover:bg-neutral-200"
          >
            {t("Hoàn tất thiết lập", "Finish setup")}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function SetupPage() {
  return (
    <Suspense fallback={null}>
      <SetupForm />
    </Suspense>
  );
}
