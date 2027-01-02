"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  AuthSession,
  CheckoutOrderRecord,
  LangCode,
  LicensedDevice,
  PlanEntitlements,
  QuotaEvent,
  SubscriptionRecord,
  UserProfile,
  WorkspaceMode,
} from "@erlangshen/contracts";
import { Check, Cpu, CreditCard, LogOut, Minus, Monitor, Settings, Shield } from "lucide-react";
import { EditorialHeader } from "@/components/EditorialHeader";
import { api, getAccessToken, updateStoredUser } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { useVbeeReady } from "@/lib/useVbeeReady";

type TabId = "overview" | "usage" | "devices" | "orders" | "sessions" | "settings";

/** Actions that ai-gateway-service charges for: Vietnamese, English. */
const QUOTA_ACTIONS: Record<string, [string, string]> = {
  script_generate: ["Viết kịch bản", "Script"],
  script_generate_refund: ["Hoàn credit kịch bản", "Script refund"],
  voice_synthesize: ["Tạo giọng đọc", "Voiceover"],
  voice_synthesize_refund: ["Hoàn credit giọng đọc", "Voiceover refund"],
};

export default function PortalPage() {
  const router = useRouter();
  const { lang, setLang, t } = useLang();
  const vbeeReady = useVbeeReady();
  const locale = lang === "vi" ? "vi-VN" : "en-US";
  const [tab, setTab] = useState<TabId>("overview");
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sub, setSub] = useState<SubscriptionRecord | null>(null);
  const [ent, setEnt] = useState<PlanEntitlements | null>(null);
  const [devices, setDevices] = useState<LicensedDevice[]>([]);
  const [orders, setOrders] = useState<CheckoutOrderRecord[]>([]);
  const [usage, setUsage] = useState<QuotaEvent[] | null>(null);
  const [sessions, setSessions] = useState<AuthSession[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  async function loadAll() {
    try {
      const [meRes, subRes, devRes, ordRes, sesRes, useRes] = await Promise.all([
        api.getMe(),
        api.getSubscription(),
        api.listDevices(),
        api.listCheckoutOrders().catch(() => ({ items: [] as CheckoutOrderRecord[] })),
        api.listSessions(),
        api.listQuotaEvents().catch(() => null),
      ]);
      setUser(meRes.user);
      setSub(subRes.subscription);
      setEnt(subRes.entitlements ?? null);
      setDevices(devRes.items);
      setOrders(ordRes.items);
      setSessions(sesRes.items);
      setUsage(useRes?.items ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Không thể tải dữ liệu Portal", "Could not load the portal"));
    }
  }

  useEffect(() => {
    if (!getAccessToken()) {
      router.replace("/login?next=/portal");
      return;
    }
    loadAll();
  }, [router]);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Không thực hiện được", "That did not work"));
    }
  }

  const revokeDevice = (id: string) => run(() => api.revokeDevice(id).then(loadAll));

  const revokeSession = (session_id?: string, revoke_others?: boolean) =>
    run(() => api.revokeSession({ session_id, revoke_others }).then(loadAll));

  const savePrefs = (patch: { preferred_lang?: LangCode; workspace_mode?: WorkspaceMode }) =>
    run(async () => {
      setSaveMsg(null);
      const res = await api.updatePreferences(patch);
      setUser(res.user);
      updateStoredUser(res.user);
      if (patch.preferred_lang) setLang(patch.preferred_lang);
      const saved = patch.preferred_lang ?? lang;
      setSaveMsg(saved === "vi" ? "Đã lưu tùy chọn tài khoản." : "Account preferences saved.");
    });

  async function handleLogout() {
    await api.logout();
    router.push("/");
  }

  const TABS: Array<{ id: TabId; label: string }> = [
    { id: "overview", label: "Overview" },
    { id: "usage", label: "AI Credits" },
    { id: "devices", label: `Devices (${devices.length})` },
    { id: "orders", label: `Orders (${orders.length})` },
    { id: "sessions", label: `Sessions (${sessions.length})` },
    { id: "settings", label: "Settings" },
  ];

  const now = new Date();
  const resets = new Date(now.getFullYear(), now.getMonth() + 1, 1).toLocaleDateString(locale);
  const creditsLeft = sub ? Math.max(0, sub.monthly_quota_credits - sub.used_quota_credits) : 0;

  return (
    <div className="mx-auto max-w-6xl px-6 pb-24 pt-28">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex-1 min-w-[260px]">
          <EditorialHeader
            eyebrow="STUDIO PORTAL // ACCOUNT"
            title={user?.display_name || user?.email || "Studio Portal"}
            meta={`PLAN: ${(sub?.plan ?? "free").toUpperCase()}`}
          />
        </div>
        <div className="flex items-center gap-3 pb-2">
          {user?.role === "admin" && (
            <Link
              href="/admin"
              className="border border-[#10b981] bg-[#10b981]/10 px-4 py-2 font-mono-tech text-xs uppercase text-[#10b981]"
            >
              Admin Console
            </Link>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 border border-white/25 px-4 py-2 font-mono-tech text-xs uppercase text-white/75 hover:border-white hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t("Đăng xuất", "Sign out")}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-8 flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`border px-4 py-2 font-eurostile text-xs font-semibold uppercase tracking-[0.14em] transition ${
              tab === item.id
                ? "border-white bg-white text-black"
                : "border-white/20 bg-black text-white/70 hover:border-white/50"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="mt-6 border border-red-400/35 bg-red-500/10 p-4 font-mono-tech text-xs text-red-200">{error}</div>
      )}

      {tab === "overview" && (
        <div className="mt-8 space-y-6">
          <div className="grid gap-5 md:grid-cols-3">
            <div className="border border-white/20 bg-[#050505] p-6">
              <div className="flex items-center justify-between font-mono-tech text-[11px] uppercase text-white/50">
                <span>Active License</span>
                <CreditCard className="h-4 w-4 text-[#10b981]" />
              </div>
              <div className="mt-3 font-eurostile-extended text-2xl font-bold uppercase text-white">
                {sub?.plan ?? "free"}
              </div>
              <p className="mt-1 font-mono-tech text-xs text-white/55">
                {sub?.max_workstations ?? 0} workstations · {sub?.billing_cycle ?? "monthly"}
              </p>
              <Link href="/pricing" className="mt-4 inline-block font-mono-tech text-xs text-white underline underline-offset-4">
                {t("Nâng cấp / Gia hạn →", "Upgrade / Renew →")}
              </Link>
            </div>

            <div className="border border-white/20 bg-[#050505] p-6">
              <div className="flex items-center justify-between font-mono-tech text-[11px] uppercase text-white/50">
                <span>{t("AI Credits còn lại", "AI credits left")}</span>
                <Cpu className="h-4 w-4 text-[#10b981]" />
              </div>
              <div className="mt-3 font-mono-tech text-2xl font-bold text-white">
                {sub ? `${creditsLeft.toLocaleString(locale)} / ${sub.monthly_quota_credits.toLocaleString(locale)}` : "—"}
              </div>
              <p className="mt-1 text-xs text-white/55">
                {t(`Đã dùng ${(sub?.used_quota_credits ?? 0).toLocaleString(locale)} · đặt lại ${resets}`, `${(sub?.used_quota_credits ?? 0).toLocaleString(locale)} used · resets ${resets}`)}
              </p>
              <button type="button" onClick={() => setTab("usage")} className="mt-4 font-mono-tech text-xs text-white underline underline-offset-4">
                {t("Xem lịch sử →", "View history →")}
              </button>
            </div>

            <div className="border border-white/20 bg-[#050505] p-6">
              <div className="flex items-center justify-between font-mono-tech text-[11px] uppercase text-white/50">
                <span>Workspace</span>
                <Shield className="h-4 w-4 text-[#10b981]" />
              </div>
              <div className="mt-3 font-mono-tech text-2xl font-bold uppercase text-white">
                {user?.workspace_mode ?? "personal"}
              </div>
              <p className="mt-1 text-xs text-white/55">{sessions.length} {t("phiên đang hoạt động", "active sessions")}</p>
            </div>
          </div>

          {ent && (
            <div className="border border-white/20 bg-[#050505] p-6">
              <div className="mb-4 font-mono-tech text-[11px] uppercase tracking-[0.2em] text-white/55">
                ENTITLEMENTS // {ent.tier.toUpperCase()}
              </div>
              <div className="grid gap-3 text-xs sm:grid-cols-2 md:grid-cols-4">
                {[
                  { label: vbeeReady ? "Vbee Voiceover" : t("Vbee (sắp có)", "Vbee (coming soon)"), ok: ent.vbeeVoiceover && vbeeReady },
                  { label: "Timeline Editing", ok: ent.timelineEdit },
                  { label: "YouTube Ingest", ok: ent.youtubeIngest },
                  { label: `Export ${ent.maxExportResolution.toUpperCase()}`, ok: ent.mp4Export },
                ].map((f) => (
                  <div key={f.label} className="flex items-center gap-2 border border-white/10 px-3 py-2.5 font-mono-tech">
                    {f.ok ? <Check className="h-3.5 w-3.5 text-[#10b981]" /> : <Minus className="h-3.5 w-3.5 text-white/30" />}
                    <span className={f.ok ? "text-white" : "text-white/40"}>{f.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "usage" && (
        <section className="mt-8 border border-white/20 bg-[#050505] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-4">
            <h2 className="flex items-center gap-2 font-eurostile text-sm font-semibold uppercase text-white">
              <Cpu className="h-4 w-4 text-[#10b981]" />
              {t("Lịch sử AI Credits", "AI credit history")}
            </h2>
            <span className="font-mono-tech text-xs text-white/55">
              {t(`Còn ${creditsLeft.toLocaleString(locale)} · đặt lại ${resets}`, `${creditsLeft.toLocaleString(locale)} left · resets ${resets}`)}
            </span>
          </div>
          <div className="divide-y divide-white/10 text-xs">
            {!usage ? (
              <p className="py-6 text-red-300">{t("Không tải được lịch sử credit.", "Could not load the credit history.")}</p>
            ) : usage.length === 0 ? (
              <p className="py-6 text-white/50">{t("Chưa có lần dùng credit nào.", "No credits used yet.")}</p>
            ) : (
              usage.map((e) => (
                <div key={e.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <div className="font-medium text-white">{QUOTA_ACTIONS[e.action]?.[lang === "vi" ? 0 : 1] ?? e.action}</div>
                    <div className="font-mono-tech text-[11px] text-white/50">{new Date(e.created_at).toLocaleString(locale)}</div>
                  </div>
                  <span className={`font-mono-tech ${e.credits < 0 ? "text-[#10b981]" : "text-white"}`}>
                    {e.credits < 0 ? "+" : "−"}
                    {Math.abs(e.credits).toLocaleString(locale)}
                  </span>
                </div>
              ))
            )}
          </div>
          <p className="mt-4 text-[11px] text-white/45">{t("Hiện 50 lần gần nhất.", "Shows the latest 50 changes.")}</p>
        </section>
      )}

      {tab === "devices" && (
        <section className="mt-8 border border-white/20 bg-[#050505] p-6">
          <div className="flex items-center justify-between border-b border-white/15 pb-4">
            <h2 className="flex items-center gap-2 font-eurostile text-sm font-semibold uppercase text-white">
              <Monitor className="h-4 w-4 text-[#10b981]" />
              Licensed Desktop Devices (HWID)
            </h2>
            <Link href="/download" className="font-mono-tech text-xs text-white underline underline-offset-4">
              {t("Tải Desktop App", "Get the desktop app")}
            </Link>
          </div>
          <div className="divide-y divide-white/10">
            {devices.length === 0 ? (
              <p className="py-6 text-xs text-white/50">{t("Chưa có thiết bị Desktop nào được ghép nối.", "No desktop has been paired yet.")}</p>
            ) : (
              devices.map((d) => (
                <div key={d.id} className="flex flex-wrap items-center justify-between gap-4 py-4 text-xs">
                  <div>
                    <div className="font-medium text-white">{d.device_name}</div>
                    <div className="font-mono-tech text-[11px] text-white/50">
                      {d.platform} ({d.arch}) · {d.app_version} · HWID: {d.hwid}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`border px-2 py-0.5 font-mono-tech text-[10px] uppercase ${
                        d.status === "active"
                          ? "border-[#10b981]/50 text-[#10b981]"
                          : "border-red-400/40 text-red-300"
                      }`}
                    >
                      {d.status}
                    </span>
                    {d.status === "active" && (
                      <button type="button" onClick={() => revokeDevice(d.id)} className="text-red-300 hover:underline">
                        {t("Thu hồi", "Revoke")}
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {tab === "orders" && (
        <section className="mt-8 border border-white/20 bg-[#050505] p-6">
          <div className="flex items-center justify-between border-b border-white/15 pb-4">
            <h2 className="font-eurostile text-sm font-semibold uppercase text-white">{t("Lịch sử đơn hàng VietQR", "VietQR orders")}</h2>
            <Link href="/pricing" className="font-mono-tech text-xs text-white underline underline-offset-4">
              {t("Tạo đơn mới", "New order")}
            </Link>
          </div>
          <div className="divide-y divide-white/10 text-xs">
            {orders.length === 0 ? (
              <p className="py-6 text-white/50">{t("Chưa có đơn hàng thanh toán nào.", "No orders yet.")}</p>
            ) : (
              orders.map((o) => (
                <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div>
                    <div className="font-mono-tech font-medium text-white">
                      {o.transfer_code} · {o.plan.toUpperCase()} ({o.billing_cycle})
                    </div>
                    <div className="font-mono-tech text-[11px] text-white/50">
                      {o.amount_vnd.toLocaleString(locale)} đ · {new Date(o.created_at).toLocaleString(locale)}
                    </div>
                  </div>
                  <span
                    className={`border px-2 py-0.5 font-mono-tech text-[10px] uppercase ${
                      o.status === "paid" ? "border-[#10b981]/50 text-[#10b981]" : "border-white/25 text-white/70"
                    }`}
                  >
                    {o.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {tab === "sessions" && (
        <section className="mt-8 border border-white/20 bg-[#050505] p-6">
          <div className="flex items-center justify-between border-b border-white/15 pb-4">
            <h2 className="font-eurostile text-sm font-semibold uppercase text-white">Active Sessions</h2>
            <button
              type="button"
              onClick={() => revokeSession(undefined, true)}
              className="border border-red-400/40 px-3 py-1.5 font-mono-tech text-[11px] uppercase text-red-300 hover:bg-red-500/10"
            >
              {t("Đăng xuất phiên khác", "Sign out other sessions")}
            </button>
          </div>
          <div className="divide-y divide-white/10 text-xs">
            {sessions.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <div className="font-medium text-white">
                    {s.device_label}{" "}
                    {s.is_current && (
                      <span className="ml-2 border border-[#10b981]/50 px-1.5 py-0.5 font-mono-tech text-[10px] text-[#10b981]">
                        CURRENT
                      </span>
                    )}
                  </div>
                  <div className="font-mono-tech text-[11px] text-white/50">
                    IP: {s.ip_address} · Active: {new Date(s.last_active_at).toLocaleString(locale)}
                  </div>
                </div>
                {!s.is_current && (
                  <button type="button" onClick={() => revokeSession(s.id)} className="text-red-300 hover:underline">
                    {t("Thu hồi", "Revoke")}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "settings" && user && (
        <section className="mt-8 max-w-xl space-y-5 border border-white/20 bg-[#050505] p-6">
          <h2 className="flex items-center gap-2 font-eurostile text-sm font-semibold uppercase text-white">
            <Settings className="h-4 w-4 text-[#10b981]" />
            Account Preferences
          </h2>
          <div>
            <label className="mb-2 block font-mono-tech text-[11px] uppercase text-white/55">{t("Ngôn ngữ", "Language")}</label>
            <div className="flex gap-2">
              {(["vi", "en"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => savePrefs({ preferred_lang: l })}
                  className={`border px-4 py-2 font-mono-tech text-xs font-semibold uppercase ${
                    user.preferred_lang === l ? "border-white bg-white text-black" : "border-white/20 text-white/65"
                  }`}
                >
                  {l === "vi" ? "Tiếng Việt" : "English"}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="mb-2 block font-mono-tech text-[11px] uppercase text-white/55">Studio Workspace</label>
            <div className="flex gap-2">
              {(["personal", "team"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => savePrefs({ workspace_mode: m })}
                  className={`border px-4 py-2 font-mono-tech text-xs font-semibold uppercase ${
                    user.workspace_mode === m ? "border-white bg-white text-black" : "border-white/20 text-white/65"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          {saveMsg && <p className="font-mono-tech text-xs text-[#10b981]">{saveMsg}</p>}
        </section>
      )}
    </div>
  );
}
