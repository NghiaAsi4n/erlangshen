import { useEffect, useState } from "react";
import type { AuthSession, CheckoutOrderRecord, LicensedDevice, QuotaEvent, SubscriptionRecord, UserProfile } from "@erlangshen/contracts";
import { locale, t } from "../../i18n";
import type { Prefs } from "../../prefs";
import { quotaUsage, type Quota } from "../../studio";
import { CONTROL, Row, Section, Table, Toggle } from "./ui";

/** Calls the server as the signed-in user and reads the reply, or throws with the server's reason. */
export type Api = <T>(path: string, init?: RequestInit) => Promise<T>;

export interface AccountProps {
  api: Api;
  signedIn: boolean;
  prefs: Prefs;
  onChangePrefs: (patch: Partial<Prefs>) => void;
  refreshToken: () => string;
  onRenamed: (name: string) => void;
  onLogin: () => void;
  onSignOut: () => void;
  onOpenWeb: (path: string) => void;
}

const date = (iso: string) => new Date(iso).toLocaleDateString(locale());
const dateTime = (iso: string) => new Date(iso).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" });

/** What the server answers, loaded once when the page opens and again on request. */
function useServer<T>(signedIn: boolean, load: () => Promise<T>) {
  const [state, setState] = useState<{ data?: T; error?: string }>({});
  const reload = () =>
    load().then(
      (data) => setState({ data }),
      (err: Error) => setState((s) => ({ ...s, error: err.message })),
    );
  useEffect(() => {
    if (signedIn) void reload();
  }, [signedIn]);
  /** Runs a change and shows the result, or why it did not work. */
  const act = (work: () => Promise<unknown>) =>
    work()
      .then(reload)
      .catch((err: Error) => setState((s) => ({ ...s, error: err.message })));
  return { ...state, act };
}

function Status({ error, loading }: { error?: string; loading: boolean }) {
  if (error) return <p role="alert" className="pb-3 text-[12.5px] text-danger">{error}</p>;
  return loading ? <p className="pb-3 text-[12.5px] text-faint">{t("Đang tải...", "Loading...")}</p> : null;
}

function SignInRow({ onLogin }: { onLogin: () => void }) {
  return (
    <Row label={t("Chưa đăng nhập", "Not signed in")} hint={t("Đăng nhập để xem tài khoản của bạn.", "Sign in to see your account.")}>
      <button type="button" onClick={onLogin} className={CONTROL}>{t("Đăng nhập", "Sign in")}</button>
    </Row>
  );
}

export function AccountPage({ api, signedIn, prefs, onChangePrefs, refreshToken, onRenamed, onLogin, onSignOut }: AccountProps) {
  const { data, error, act } = useServer(signedIn, async () => {
    // One after the other: both may need to renew the access token, and a refresh token works once
    const { user } = await api<{ user: UserProfile }>("/auth/me");
    const { items: sessions } = await api<{ items: AuthSession[] }>("/auth/sessions", { headers: { "x-refresh-token": refreshToken() } });
    const { items: devices } = await api<{ items: LicensedDevice[] }>("/auth/devices");
    return { user, sessions, devices };
  });
  const [fullName, setFullName] = useState<string | null>(null);
  const user = data?.user;
  const name = fullName ?? user?.display_name ?? "";
  const sessions = data?.sessions.filter((s) => !s.revoked_at) ?? [];
  const devices = data?.devices.filter((d) => d.status === "active") ?? [];
  const post = (path: string, body: unknown) => api(path, { method: "POST", body: JSON.stringify(body) });

  function saveName() {
    const display_name = name.trim();
    if (!user?.user_name || !display_name || display_name === user.display_name) return;
    void act(async () => {
      await post("/auth/setup", { user_name: user.user_name, display_name, workspace_mode: user.workspace_mode ?? "personal" });
      onRenamed(display_name);
      setFullName(null);
    });
  }

  return (
    <>
      <Section title={t("Hồ sơ", "Profile")}>
        {!signedIn && <SignInRow onLogin={onLogin} />}
        {signedIn && <Status error={error} loading={!data} />}
        {user && (
          <Row label={t("Họ tên", "Full name")} hint={user.user_name ? undefined : t("Hoàn tất thiết lập tài khoản trên web để đổi.", "Finish setting up your account on the website to change it.")}>
            <input
              aria-label={t("Họ tên", "Full name")}
              value={name}
              maxLength={80}
              disabled={!user.user_name}
              onChange={(e) => setFullName(e.target.value)}
              onBlur={saveName}
              onKeyDown={(e) => e.key === "Enter" && saveName()}
              className={`${CONTROL} w-60`}
            />
          </Row>
        )}
        <Row label={t("Erlang Shen nên gọi bạn là gì?", "What should Erlang Shen call you?")}>
          <input
            aria-label={t("Tên gọi", "Name to call you")}
            value={prefs.callName}
            maxLength={40}
            onChange={(e) => onChangePrefs({ callName: e.target.value })}
            className={`${CONTROL} w-60`}
          />
        </Row>
        <Toggle label={t("Chào bạn bằng tên", "Greet you by name")} checked={prefs.greetByName} onChange={(greetByName) => onChangePrefs({ greetByName })} />
        {user && (
          <>
            <Row label="Email"><span className="text-[13px] text-muted">{user.email}</span></Row>
            <Row label={t("Mã tài khoản", "Account ID")} hint={user.id}>
              <button type="button" onClick={() => void navigator.clipboard.writeText(user.id)} className={CONTROL}>{t("Sao chép", "Copy")}</button>
            </Row>
          </>
        )}
      </Section>

      {data && (
        <>
          <Section title={t("Nơi bạn đang đăng nhập", "Where you're logged in")}>
            <Table
              head={[t("Thiết bị", "Device"), "IP", t("Đăng nhập", "Signed in"), t("Hoạt động", "Last active"), ""]}
              rows={sessions.map((s) => ({
                key: s.id,
                cells: [
                  <>
                    {s.device_label}
                    {s.is_current && <span className="ml-2 rounded-full bg-hover px-2 py-0.5 text-[11.5px] text-link">{t("Hiện tại", "Current")}</span>}
                  </>,
                  s.ip_address,
                  date(s.created_at),
                  dateTime(s.last_active_at),
                  !s.is_current && (
                    <button type="button" onClick={() => void act(() => post("/auth/sessions/revoke", { session_id: s.id }))} className={CONTROL}>{t("Đăng xuất", "Log out")}</button>
                  ),
                ],
              }))}
            />
            <Row label={t("Các thiết bị khác", "Other devices")}>
              <button
                type="button"
                disabled={sessions.every((s) => s.is_current)}
                onClick={() => void act(() => post("/auth/sessions/revoke", { revoke_others: true, current_refresh_token: refreshToken() }))}
                className={CONTROL}
              >
                {t("Đăng xuất tất cả", "Log out all")}
              </button>
            </Row>
            <Row label={t("Máy này", "This computer")}>
              <button type="button" onClick={onSignOut} className={CONTROL}>{t("Đăng xuất", "Log out")}</button>
            </Row>
          </Section>

          <Section title={t("Máy được cấp phép", "Licensed computers")}>
            {devices.length ? (
              <Table
                head={[t("Tên", "Name"), t("Hệ điều hành", "Platform"), t("Thêm ngày", "Added"), t("Lần cuối", "Last seen"), ""]}
                rows={devices.map((d) => ({
                  key: d.id,
                  cells: [
                    d.device_name,
                    d.platform,
                    date(d.created_at),
                    dateTime(d.last_seen_at),
                    <button type="button" onClick={() => void act(() => post("/auth/devices/revoke", { device_id: d.id }))} className={CONTROL}>{t("Gỡ", "Remove")}</button>,
                  ],
                }))}
              />
            ) : (
              <p className="py-3 text-[13px] text-faint">{t("Chưa có máy nào được cấp phép.", "No licensed computers.")}</p>
            )}
          </Section>
        </>
      )}
    </>
  );
}

export function BillingPage({ api, signedIn, onLogin, onOpenWeb }: AccountProps) {
  const { data, error } = useServer(signedIn, async () => {
    const { subscription } = await api<{ subscription: SubscriptionRecord }>("/auth/subscription");
    const { items } = await api<{ items: CheckoutOrderRecord[] }>("/auth/checkout/orders");
    return { subscription, orders: items };
  });
  if (!signedIn) return <SignInRow onLogin={onLogin} />;
  const sub = data?.subscription;
  const status = { pending: t("Chờ thanh toán", "Pending"), paid: t("Đã trả", "Paid"), expired: t("Hết hạn", "Expired"), canceled: t("Đã huỷ", "Canceled") };
  return (
    <>
      <Status error={error} loading={!data} />
      {sub && (
        <Section title={t("Gói dịch vụ", "Plan")}>
          <Row
            label={sub.plan.toUpperCase()}
            hint={[
              sub.billing_cycle === "annual" ? t("Theo năm", "Annual") : t("Theo tháng", "Monthly"),
              sub.renews_at && t(`gia hạn ${date(sub.renews_at)}`, `renews ${date(sub.renews_at)}`),
            ]
              .filter(Boolean)
              .join(" · ")}
          >
            <button type="button" onClick={() => onOpenWeb("/pricing")} className={CONTROL}>{t("Đổi gói", "Adjust plan")}</button>
          </Row>
        </Section>
      )}
      {data && (
        <Section title={t("Đơn thanh toán", "Invoices")}>
          {data.orders.length ? (
            <Table
              head={[t("Ngày", "Date"), t("Gói", "Plan"), t("Số tiền", "Total"), t("Trạng thái", "Status")]}
              rows={data.orders.map((o) => ({
                key: o.id,
                cells: [date(o.created_at), o.plan.toUpperCase(), `${o.amount_vnd.toLocaleString(locale())} ₫`, status[o.status]],
              }))}
            />
          ) : (
            <p className="py-3 text-[13px] text-faint">{t("Chưa có đơn nào.", "No invoices yet.")}</p>
          )}
        </Section>
      )}
    </>
  );
}

export function UsagePage({ api, signedIn, onLogin }: AccountProps) {
  const { data, error } = useServer(signedIn, async () => {
    const { plan, quota } = await api<{ plan: string; quota: Quota }>("/auth/entitlements");
    const { items } = await api<{ items: QuotaEvent[] }>("/auth/entitlements/usage");
    return { plan, quota, events: items };
  });
  if (!signedIn) return <SignInRow onLogin={onLogin} />;
  const usage = data && quotaUsage(data.quota, new Date());
  const actions: Record<string, string> = {
    script_generate: t("Viết kịch bản", "Script"),
    script_generate_refund: t("Hoàn credit kịch bản", "Script refund"),
    voice_synthesize: t("Tạo giọng đọc", "Voiceover"),
    voice_synthesize_refund: t("Hoàn credit giọng đọc", "Voiceover refund"),
  };
  return (
    <>
      <Status error={error} loading={!data} />
      {data && usage && (
        <>
          <Section title={`${t("Mức sử dụng", "Your usage")} · ${data.plan.toUpperCase()}`}>
            <Row
              label={t("Tháng này", "This month")}
              hint={t(
                `Còn ${data.quota.remaining.toLocaleString(locale())} / ${data.quota.limit.toLocaleString(locale())} credits · đặt lại ${usage.resets}`,
                `${data.quota.remaining.toLocaleString(locale())} of ${data.quota.limit.toLocaleString(locale())} credits left · resets ${usage.resets}`,
              )}
            >
              <div className="flex shrink-0 items-center gap-3">
                <div role="progressbar" aria-valuenow={usage.percent} className="h-2 w-52 overflow-hidden rounded-full bg-active">
                  <div className="h-full bg-link" style={{ width: `${usage.percent}%` }} />
                </div>
                <span className="w-10 text-right text-[13px] text-muted">{usage.percent}%</span>
              </div>
            </Row>
          </Section>
          <Section title={t("Lịch sử", "History")}>
            {data.events.length ? (
              <Table
                head={[t("Thời gian", "Time"), t("Việc", "Task"), "Credits"]}
                rows={data.events.map((e) => ({
                  key: e.id,
                  cells: [dateTime(e.created_at), actions[e.action] ?? e.action, e.credits.toLocaleString(locale())],
                }))}
              />
            ) : (
              <p className="py-3 text-[13px] text-faint">{t("Chưa dùng credit nào.", "No credits used yet.")}</p>
            )}
          </Section>
        </>
      )}
    </>
  );
}
