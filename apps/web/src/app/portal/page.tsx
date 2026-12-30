"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  AuthSession,
  LangCode,
  LicensedDevice,
  SubscriptionRecord,
  UserProfile,
  WorkspaceMode,
} from "@erlangshen/contracts";
import { Cpu, CreditCard, LogOut, Monitor, Settings, Shield } from "lucide-react";
import { api, getAccessToken, updateStoredUser } from "@/lib/api";

type TabId = "overview" | "devices" | "sessions" | "settings";

export default function PortalPage() {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("overview");
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sub, setSub] = useState<SubscriptionRecord | null>(null);
  const [devices, setDevices] = useState<LicensedDevice[]>([]);
  const [sessions, setSessions] = useState<AuthSession[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  async function loadAll() {
    try {
      const [meRes, subRes, devRes, sesRes] = await Promise.all([
        api.getMe(),
        api.getSubscription(),
        api.listDevices(),
        api.listSessions(),
      ]);
      setUser(meRes.user);
      setSub(subRes.subscription);
      setDevices(devRes.items);
      setSessions(sesRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tải dữ liệu Portal");
    }
  }

  useEffect(() => {
    if (!getAccessToken()) {
      router.replace("/login?next=/portal");
      return;
    }
    loadAll();
  }, [router]);

  async function revokeDevice(id: string) {
    await api.revokeDevice(id);
    await loadAll();
  }

  async function revokeSession(session_id?: string, revoke_others?: boolean) {
    await api.revokeSession({ session_id, revoke_others });
    await loadAll();
  }

  async function savePrefs(patch: { preferred_lang?: LangCode; workspace_mode?: WorkspaceMode }) {
    setSaveMsg(null);
    const res = await api.updatePreferences(patch);
    setUser(res.user);
    updateStoredUser(res.user);
    setSaveMsg("Đã lưu tùy chọn tài khoản.");
  }

  async function handleLogout() {
    await api.logout();
    router.push("/");
  }

  const TABS: Array<{ id: TabId; label: string }> = [
    { id: "overview", label: "Overview" },
    { id: "devices", label: `Devices (${devices.length})` },
    { id: "sessions", label: `Sessions (${sessions.length})` },
    { id: "settings", label: "Account Settings" },
  ];

  return (
    <div className="mx-auto max-w-6xl px-6 py-16">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <p className="font-mono-tech text-xs uppercase tracking-[0.2em] text-amber-300">Erlang Shen Studio Portal</p>
          <h1 className="mt-1 text-2xl font-bold text-white">
            Xin chào, {user?.display_name || user?.email || "..."}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {user?.role === "admin" && (
            <Link
              href="/admin"
              className="rounded-lg border border-amber-300/40 bg-amber-400/10 px-4 py-2 text-xs font-semibold text-amber-200"
            >
              Admin Console
            </Link>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-xs text-zinc-300 hover:bg-white/5"
          >
            <LogOut className="h-3.5 w-3.5" />
            Đăng xuất
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
              tab === t.id ? "bg-amber-300 text-black" : "bg-white/5 text-zinc-300 hover:bg-white/10"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="mt-6 rounded-xl border border-red-400/30 bg-red-500/10 p-4 text-xs text-red-200">{error}</div>
      )}

      {tab === "overview" && (
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-[#101015] p-6">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Active License</span>
              <CreditCard className="h-4 w-4 text-amber-300" />
            </div>
            <div className="mt-3 font-display-cinema text-2xl font-bold uppercase text-white">
              {sub?.plan ?? "free"}
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              {sub?.max_workstations ?? 0} desktop workstations · {sub?.billing_cycle ?? "monthly"}
            </p>
            <Link href="/pricing" className="mt-4 inline-block text-xs font-medium text-amber-300 hover:underline">
              Quản lý gói cước →
            </Link>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#101015] p-6">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>AI Quota</span>
              <Cpu className="h-4 w-4 text-amber-300" />
            </div>
            <div className="mt-3 font-mono-tech text-2xl font-bold text-white">
              {sub ? `${sub.used_quota_credits} / ${sub.monthly_quota_credits}` : "0 / 0"}
            </div>
            <p className="mt-1 text-xs text-zinc-400">Credits đã dùng trong chu kỳ tháng</p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#101015] p-6">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Studio Workspace</span>
              <Shield className="h-4 w-4 text-amber-300" />
            </div>
            <div className="mt-3 font-mono-tech text-2xl font-bold uppercase text-white">
              {user?.workspace_mode ?? "personal"}
            </div>
            <p className="mt-1 text-xs text-zinc-400">{sessions.length} phiên đang hoạt động</p>
          </div>
        </div>
      )}

      {tab === "devices" && (
        <section className="mt-8 rounded-2xl border border-white/10 bg-[#101015] p-6">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Monitor className="h-4 w-4 text-amber-300" />
              Licensed Desktop Devices (HWID)
            </h2>
            <Link href="/download" className="text-xs text-amber-300 hover:underline">
              Tải Desktop App
            </Link>
          </div>
          <div className="mt-4 divide-y divide-white/10">
            {devices.length === 0 ? (
              <p className="py-6 text-xs text-zinc-500">Chưa có thiết bị Desktop nào được ghép nối.</p>
            ) : (
              devices.map((d) => (
                <div key={d.id} className="flex flex-wrap items-center justify-between gap-4 py-3 text-xs">
                  <div>
                    <div className="font-medium text-white">{d.device_name}</div>
                    <div className="font-mono-tech text-[11px] text-zinc-500">
                      {d.platform} ({d.arch}) · {d.app_version} · HWID: {d.hwid}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[10px] uppercase ${
                        d.status === "active"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-red-500/15 text-red-300"
                      }`}
                    >
                      {d.status}
                    </span>
                    {d.status === "active" && (
                      <button
                        type="button"
                        onClick={() => revokeDevice(d.id)}
                        className="text-red-300 hover:underline"
                      >
                        Thu hồi
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {tab === "sessions" && (
        <section className="mt-8 rounded-2xl border border-white/10 bg-[#101015] p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Active Sessions</h2>
            <button
              type="button"
              onClick={() => revokeSession(undefined, true)}
              className="rounded-lg border border-red-400/30 px-3 py-1.5 text-xs text-red-300 hover:bg-red-500/10"
            >
              Đăng xuất tất cả phiên khác
            </button>
          </div>
          <div className="mt-4 divide-y divide-white/10 text-xs">
            {sessions.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="font-medium text-white">
                    {s.device_label}{" "}
                    {s.is_current && (
                      <span className="ml-2 rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono-tech text-[10px] text-emerald-300">
                        CURRENT
                      </span>
                    )}
                  </div>
                  <div className="font-mono-tech text-[11px] text-zinc-500">
                    IP: {s.ip_address} · Active: {new Date(s.last_active_at).toLocaleString("vi-VN")}
                  </div>
                </div>
                {!s.is_current && (
                  <button
                    type="button"
                    onClick={() => revokeSession(s.id)}
                    className="text-red-300 hover:underline"
                  >
                    Thu hồi
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "settings" && user && (
        <section className="mt-8 max-w-xl rounded-2xl border border-white/10 bg-[#101015] p-6 space-y-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            <Settings className="h-4 w-4 text-amber-300" />
            Account Preferences
          </h2>
          <div>
            <label className="mb-2 block text-xs text-zinc-400">Ngôn ngữ giao diện</label>
            <div className="flex gap-2">
              {(["vi", "en"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => savePrefs({ preferred_lang: l })}
                  className={`rounded-lg border px-4 py-2 text-xs font-semibold uppercase ${
                    user.preferred_lang === l
                      ? "border-amber-300 bg-amber-400/15 text-amber-200"
                      : "border-white/10 text-zinc-400"
                  }`}
                >
                  {l === "vi" ? "Tiếng Việt" : "English"}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="mb-2 block text-xs text-zinc-400">Chế độ Studio Workspace</label>
            <div className="flex gap-2">
              {(["personal", "team"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => savePrefs({ workspace_mode: m })}
                  className={`rounded-lg border px-4 py-2 text-xs font-semibold uppercase ${
                    user.workspace_mode === m
                      ? "border-amber-300 bg-amber-400/15 text-amber-200"
                      : "border-white/10 text-zinc-400"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          {saveMsg && <p className="text-xs text-emerald-300">{saveMsg}</p>}
        </section>
      )}
    </div>
  );
}
