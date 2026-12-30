"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { FeedbackItem, LicensedDevice, UserProfile } from "@erlangshen/contracts";
import { Ban, CheckCircle, ShieldAlert, Users, Monitor, MessageSquare } from "lucide-react";
import { api, getStoredUser } from "@/lib/api";

export default function AdminPage() {
  const router = useRouter();
  const [overview, setOverview] = useState<{
    total_users: number;
    total_devices: number;
    total_releases: number;
  } | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [devices, setDevices] = useState<LicensedDevice[]>([]);
  const [bannedHwids, setBannedHwids] = useState<string[]>([]);
  const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function loadAll() {
    try {
      const [ov, us, dv, fb] = await Promise.all([
        api.adminOverview(),
        api.adminUsers(),
        api.adminDevices(),
        api.adminFeedbacks(),
      ]);
      setOverview(ov);
      setUsers(us.items);
      setDevices(dv.items);
      setBannedHwids(dv.banned_hwids);
      setFeedbacks(fb.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tải dữ liệu Admin");
    }
  }

  useEffect(() => {
    const u = getStoredUser();
    if (!u || u.role !== "admin") {
      router.replace("/login?next=/admin");
      return;
    }
    loadAll();
  }, [router]);

  async function toggleBan(hwid: string) {
    if (bannedHwids.includes(hwid)) {
      await api.adminUnbanHwid(hwid);
    } else {
      await api.adminBanHwid(hwid);
    }
    await loadAll();
  }

  async function resolveFeedback(id: string) {
    await api.adminUpdateFeedback(id, "resolved");
    await loadAll();
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-16">
      <div className="border-b border-white/10 pb-5">
        <p className="font-mono-tech text-xs uppercase tracking-[0.2em] text-amber-300">Erlang Shen Control Plane</p>
        <h1 className="mt-1 font-display-cinema text-3xl font-bold text-white">Admin Dashboard</h1>
      </div>

      {error && (
        <div className="mt-6 rounded-xl border border-red-400/30 bg-red-500/10 p-4 text-xs text-red-200">{error}</div>
      )}

      <div className="mt-8 grid gap-5 md:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-[#101015] p-6">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Total Users</span>
            <Users className="h-4 w-4 text-amber-300" />
          </div>
          <div className="mt-3 font-mono-tech text-3xl font-bold text-white">{overview?.total_users ?? 0}</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#101015] p-6">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Licensed Devices</span>
            <Monitor className="h-4 w-4 text-amber-300" />
          </div>
          <div className="mt-3 font-mono-tech text-3xl font-bold text-white">{overview?.total_devices ?? 0}</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#101015] p-6">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Banned HWIDs</span>
            <ShieldAlert className="h-4 w-4 text-red-400" />
          </div>
          <div className="mt-3 font-mono-tech text-3xl font-bold text-white">{bannedHwids.length}</div>
        </div>
      </div>

      {/* Users */}
      <section className="mt-10 rounded-2xl border border-white/10 bg-[#101015] p-6">
        <h2 className="text-base font-semibold text-white">Users ({users.length})</h2>
        <div className="mt-4 divide-y divide-white/10 text-xs">
          {users.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <div className="font-medium text-white">{u.email}</div>
                <div className="font-mono-tech text-[11px] text-zinc-500">
                  {u.id} · @{u.user_name ?? "unset"} · {u.workspace_mode ?? "none"}
                </div>
              </div>
              <span className="rounded-full border border-white/15 px-2.5 py-0.5 font-mono-tech text-[10px] uppercase text-amber-200">
                {u.role}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Devices & HWID Ban */}
      <section className="mt-8 rounded-2xl border border-white/10 bg-[#101015] p-6">
        <h2 className="text-base font-semibold text-white">Desktop Devices &amp; HWID Enforcement</h2>
        <div className="mt-4 divide-y divide-white/10 text-xs">
          {devices.map((d) => {
            const isBanned = bannedHwids.includes(d.hwid);
            return (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="font-medium text-white">{d.device_name}</div>
                  <div className="font-mono-tech text-[11px] text-zinc-500">
                    {d.platform} · user: {d.user_id} · HWID: {d.hwid}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleBan(d.hwid)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    isBanned ? "bg-emerald-500/20 text-emerald-300" : "bg-red-500/20 text-red-300"
                  }`}
                >
                  <Ban className="h-3.5 w-3.5" />
                  {isBanned ? "Unban HWID" : "Ban HWID"}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Feedback */}
      <section className="mt-8 rounded-2xl border border-white/10 bg-[#101015] p-6">
        <h2 className="flex items-center gap-2 text-base font-semibold text-white">
          <MessageSquare className="h-4 w-4 text-amber-300" />
          User Feedback ({feedbacks.length})
        </h2>
        <div className="mt-4 divide-y divide-white/10 text-xs">
          {feedbacks.length === 0 ? (
            <p className="py-4 text-zinc-500">Chưa có phản hồi nào.</p>
          ) : (
            feedbacks.map((f) => (
              <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="font-medium text-white">{f.subject}</div>
                  <p className="text-zinc-400">{f.message}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-tech text-[10px] uppercase text-zinc-400">{f.status}</span>
                  {f.status !== "resolved" && (
                    <button
                      type="button"
                      onClick={() => resolveFeedback(f.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-emerald-300"
                    >
                      <CheckCircle className="h-3 w-3" />
                      Resolve
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
