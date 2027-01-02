import crypto from "node:crypto";
import { openDb, type Db, type Sql } from "@erlangshen/contracts/db";
import { isDevMode } from "@erlangshen/contracts/server";
import {
  PLAN_CATALOG,
  type BillingCycle,
  type CheckoutOrderRecord,
  type LicensedDevice,
  type PaidPlanTier,
  type PlanTier,
  type QuotaEvent,
  type SubscriptionRecord,
} from "@erlangshen/contracts";

const FREE_LIMITS = { maxWorkstations: 0, monthlyQuotaCredits: 100 };

const MIGRATIONS = [
  `CREATE TABLE subscriptions (
     user_id text PRIMARY KEY,
     plan text NOT NULL DEFAULT 'free',
     billing_cycle text NOT NULL DEFAULT 'monthly',
     status text NOT NULL DEFAULT 'active',
     max_workstations int NOT NULL,
     monthly_quota_credits int NOT NULL,
     used_quota_credits int NOT NULL DEFAULT 0 CHECK (used_quota_credits >= 0),
     quota_month date NOT NULL DEFAULT date_trunc('month', now()),
     renews_at timestamptz,
     updated_at timestamptz NOT NULL DEFAULT now()
   );
   CREATE TABLE devices (
     id text PRIMARY KEY,
     user_id text NOT NULL,
     hwid text NOT NULL,
     device_name text NOT NULL,
     platform text NOT NULL,
     arch text NOT NULL,
     app_version text NOT NULL,
     status text NOT NULL DEFAULT 'active',
     last_seen_at timestamptz NOT NULL DEFAULT now(),
     created_at timestamptz NOT NULL DEFAULT now()
   );
   CREATE INDEX devices_user_id_idx ON devices (user_id);
   CREATE UNIQUE INDEX devices_active_key ON devices (user_id, hwid) WHERE status = 'active';
   CREATE TABLE orders (
     id text PRIMARY KEY,
     user_id text NOT NULL,
     plan text NOT NULL,
     billing_cycle text NOT NULL,
     amount_vnd int NOT NULL,
     transfer_code text NOT NULL UNIQUE,
     bank_name text NOT NULL,
     bank_account_no text NOT NULL,
     bank_account_name text NOT NULL,
     qr_url text NOT NULL,
     status text NOT NULL DEFAULT 'pending',
     created_at timestamptz NOT NULL DEFAULT now(),
     expires_at timestamptz NOT NULL,
     paid_at timestamptz
   );
   CREATE INDEX orders_user_id_idx ON orders (user_id);
   CREATE TABLE banned_hwids (hwid text PRIMARY KEY);
   CREATE TABLE quota_events (
     id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
     user_id text NOT NULL,
     credits int NOT NULL,
     action text NOT NULL,
     created_at timestamptz NOT NULL DEFAULT now()
   );`,
  "CREATE INDEX quota_events_user ON quota_events (user_id, id DESC)",
  `ALTER TABLE quota_events ADD COLUMN status text NOT NULL DEFAULT 'settled';
   CREATE INDEX quota_events_pending ON quota_events (user_id) WHERE status = 'pending';`,
];

/** Longer than any AI request takes. A charge nobody settled by then lost its AI gateway, so it is returned. */
const CHARGE_HOLD = "30 minutes";

const SUB = `user_id, plan, billing_cycle, status, max_workstations, monthly_quota_credits,
  used_quota_credits, renews_at, updated_at`;
/** A pending order past its deadline reads as expired without needing a write. */
const ORDER = `id, user_id, plan, billing_cycle, amount_vnd, transfer_code, bank_name, bank_account_no,
  bank_account_name, qr_url, created_at, expires_at, paid_at,
  CASE WHEN status = 'pending' AND expires_at < now() THEN 'expired' ELSE status END AS status`;

const newId = (prefix: string) => `${prefix}_${crypto.randomBytes(6).toString("hex")}`;

export interface PaymentAccount {
  bin: string;
  bankName: string;
  accountNo: string;
  accountName: string;
}

/** Null outside dev mode until configured, so nobody is asked to pay into a made-up account. */
export function paymentAccount(): PaymentAccount | null {
  const accountNo = process.env.VIETQR_ACCOUNT_NO?.trim();
  if (!accountNo && !isDevMode()) return null;
  return {
    bin: process.env.VIETQR_BANK_BIN || "970422",
    bankName: process.env.VIETQR_BANK_NAME || "MB Bank (VietQR)",
    accountNo: accountNo || "0000000000",
    accountName: process.env.VIETQR_ACCOUNT_NAME || "ERLANG SHEN SANDBOX",
  };
}

export class LicenseStore {
  private constructor(readonly db: Db) {}

  static async open(db?: Db): Promise<LicenseStore> {
    const store = new LicenseStore(db ?? (await openDb({ schema: "license_db", migrations: MIGRATIONS })));
    if (isDevMode()) await store.seedDevAccounts();
    return store;
  }

  /** Plans for the public dev accounts that auth-service seeds. */
  private async seedDevAccounts() {
    const [existing] = await this.db.query("SELECT 1 FROM subscriptions LIMIT 1");
    if (existing) return;
    await this.setPlan("usr_admin_001", "ultra", "annual");
    await this.setPlan("usr_demo_001", "pro", "monthly");
  }

  // Subscriptions

  /** Creates the free plan on first use, starts a new quota month, ends a lapsed paid plan and returns abandoned charges. */
  async getSubscription(userId: string, sql: Sql = this.db): Promise<SubscriptionRecord> {
    await this.returnCharges(userId, null, sql);
    await sql.query(
      `INSERT INTO subscriptions (user_id, max_workstations, monthly_quota_credits)
       VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
      [userId, FREE_LIMITS.maxWorkstations, FREE_LIMITS.monthlyQuotaCredits],
    );
    await sql.query(
      `UPDATE subscriptions SET used_quota_credits = 0, quota_month = date_trunc('month', now())
       WHERE user_id = $1 AND quota_month < date_trunc('month', now())`,
      [userId],
    );
    await sql.query(
      `UPDATE subscriptions SET plan = 'free', billing_cycle = 'monthly', renews_at = NULL, updated_at = now(),
         max_workstations = $2, monthly_quota_credits = $3
       WHERE user_id = $1 AND renews_at < now()`,
      [userId, FREE_LIMITS.maxWorkstations, FREE_LIMITS.monthlyQuotaCredits],
    );
    return (await sql.query<SubscriptionRecord>(`SELECT ${SUB} FROM subscriptions WHERE user_id = $1`, [userId]))[0];
  }

  async setPlan(
    userId: string,
    plan: PlanTier,
    billingCycle: BillingCycle,
    sql: Sql = this.db,
  ): Promise<SubscriptionRecord> {
    const limits = plan === "free" ? FREE_LIMITS : PLAN_CATALOG[plan];
    const days = plan === "free" ? null : billingCycle === "annual" ? 365 : 30;
    const [sub] = await sql.query<SubscriptionRecord>(
      `INSERT INTO subscriptions (user_id, plan, billing_cycle, max_workstations, monthly_quota_credits, renews_at)
       VALUES ($1, $2, $3, $4, $5, now() + $6::int * interval '1 day')
       ON CONFLICT (user_id) DO UPDATE SET plan = excluded.plan, billing_cycle = excluded.billing_cycle,
         status = 'active', max_workstations = excluded.max_workstations,
         monthly_quota_credits = excluded.monthly_quota_credits, renews_at = excluded.renews_at, updated_at = now()
       RETURNING ${SUB}`,
      [userId, plan, billingCycle, limits.maxWorkstations, limits.monthlyQuotaCredits, days],
    );
    return sub;
  }

  /**
   * Returns undefined, taking nothing, when the credits left this month are not enough. The charge stays pending until
   * `settleCharge` or `refundCharge`.
   */
  async consumeQuota(
    userId: string,
    credits: number,
    action: string,
  ): Promise<{ subscription: SubscriptionRecord; chargeId: number } | undefined> {
    await this.getSubscription(userId);
    return this.db.tx(async (sql) => {
      // The check and the deduction are one statement, so parallel requests cannot overspend
      const [subscription] = await sql.query<SubscriptionRecord>(
        `UPDATE subscriptions SET used_quota_credits = used_quota_credits + $2
         WHERE user_id = $1 AND used_quota_credits + $2 <= monthly_quota_credits RETURNING ${SUB}`,
        [userId, credits],
      );
      if (!subscription) return undefined;
      const [charge] = await sql.query<{ id: number }>(
        "INSERT INTO quota_events (user_id, credits, action, status) VALUES ($1, $2, $3, 'pending') RETURNING id::int",
        [userId, credits, action],
      );
      return { subscription, chargeId: charge.id };
    });
  }

  /** The user got the result, so the charge is final. Returns false when it was already settled or returned. */
  async settleCharge(userId: string, chargeId: number): Promise<boolean> {
    const rows = await this.db.query(
      "UPDATE quota_events SET status = 'settled' WHERE id = $1 AND user_id = $2 AND status = 'pending' RETURNING id",
      [chargeId, userId],
    );
    return rows.length > 0;
  }

  /** Returns false, giving nothing back, when the charge was already settled or returned. */
  async refundCharge(userId: string, chargeId: number): Promise<boolean> {
    return (await this.returnCharges(userId, chargeId, this.db)) > 0;
  }

  /** Gives back one pending charge, or with null all that are past the hold. Returns how many. */
  private async returnCharges(userId: string, chargeId: number | null, sql: Sql): Promise<number> {
    // One statement, so a charge is never marked as returned without its credits. Credits of an earlier month are not
    // added to this one. Locked rows are being settled or returned by another request
    const [{ n }] = await sql.query<{ n: number }>(
      `WITH due AS (
         SELECT id FROM quota_events WHERE user_id = $1 AND status = 'pending'
           AND CASE WHEN $2::bigint IS NULL THEN created_at < now() - interval '${CHARGE_HOLD}' ELSE id = $2 END
         FOR UPDATE SKIP LOCKED
       ), returned AS (
         UPDATE quota_events e SET status = 'refunded' FROM due WHERE e.id = due.id
         RETURNING e.user_id, e.credits, e.action, date_trunc('month', e.created_at)::date AS month
       ), logged AS (
         INSERT INTO quota_events (user_id, credits, action) SELECT user_id, -credits, action || '_refund' FROM returned
       ), credited AS (
         UPDATE subscriptions s SET used_quota_credits = greatest(0, s.used_quota_credits - r.credits)
         FROM (SELECT month, sum(credits)::int AS credits FROM returned GROUP BY month) r
         WHERE s.user_id = $1 AND s.quota_month = r.month
       )
       SELECT count(*)::int AS n FROM returned`,
      [userId, chargeId],
    );
    return n;
  }

  /** The latest changes of the user's AI credits, newest first. */
  async listQuotaEvents(userId: string): Promise<QuotaEvent[]> {
    await this.returnCharges(userId, null, this.db);
    return this.db.query<QuotaEvent>(
      "SELECT id::int, credits, action, created_at FROM quota_events WHERE user_id = $1 ORDER BY quota_events.id DESC LIMIT 50",
      [userId],
    );
  }

  // Orders

  async createOrder(
    userId: string,
    plan: PaidPlanTier,
    billingCycle: BillingCycle,
    account: PaymentAccount,
  ): Promise<CheckoutOrderRecord> {
    const pricing = PLAN_CATALOG[plan];
    const amount = billingCycle === "annual" ? pricing.annualTotalPriceVnd : pricing.monthlyPriceVnd;
    const transferCode = `ES${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const qrUrl =
      `https://img.vietqr.io/image/${account.bin}-${account.accountNo}-compact2.png` +
      `?amount=${amount}&addInfo=${encodeURIComponent(transferCode)}` +
      `&accountName=${encodeURIComponent(account.accountName)}`;
    const [order] = await this.db.query<CheckoutOrderRecord>(
      `INSERT INTO orders (id, user_id, plan, billing_cycle, amount_vnd, transfer_code, bank_name, bank_account_no,
         bank_account_name, qr_url, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now() + interval '15 minutes') RETURNING ${ORDER}`,
      [
        newId("ord"),
        userId,
        plan,
        billingCycle,
        amount,
        transferCode,
        account.bankName,
        account.accountNo,
        account.accountName,
        qrUrl,
      ],
    );
    return order;
  }

  async getOrder(id: string): Promise<CheckoutOrderRecord | undefined> {
    return (await this.db.query<CheckoutOrderRecord>(`SELECT ${ORDER} FROM orders WHERE id = $1`, [id]))[0];
  }

  async listOrders(userId?: string): Promise<CheckoutOrderRecord[]> {
    return this.db.query<CheckoutOrderRecord>(
      `SELECT ${ORDER} FROM orders WHERE $1::text IS NULL OR user_id = $1 ORDER BY created_at DESC, id`,
      [userId ?? null],
    );
  }

  /** Marks the order paid and grants the plan together. Repeating it does not extend the plan. */
  async markOrderPaid(
    id: string,
    { allowExpired = false } = {},
  ): Promise<{ order: CheckoutOrderRecord; subscription: SubscriptionRecord } | undefined> {
    return this.db.tx(async (sql) => {
      const [paid] = await sql.query<CheckoutOrderRecord>(
        `UPDATE orders SET status = 'paid', paid_at = now()
         WHERE id = $1 AND status = 'pending' AND ($2 OR expires_at > now()) RETURNING ${ORDER}`,
        [id, allowExpired],
      );
      if (paid) {
        return { order: paid, subscription: await this.setPlan(paid.user_id, paid.plan, paid.billing_cycle, sql) };
      }
      const [order] = await sql.query<CheckoutOrderRecord>(`SELECT ${ORDER} FROM orders WHERE id = $1`, [id]);
      if (order?.status !== "paid") return undefined;
      return { order, subscription: await this.getSubscription(order.user_id, sql) };
    });
  }

  async cancelOrder(id: string): Promise<CheckoutOrderRecord | undefined> {
    const rows = await this.db.query<CheckoutOrderRecord>(
      `UPDATE orders SET status = 'canceled' WHERE id = $1 AND status <> 'paid' RETURNING ${ORDER}`,
      [id],
    );
    return rows[0];
  }

  // Devices

  async listDevices(userId?: string): Promise<LicensedDevice[]> {
    return this.db.query<LicensedDevice>(
      "SELECT * FROM devices WHERE $1::text IS NULL OR user_id = $1 ORDER BY created_at, id",
      [userId ?? null],
    );
  }

  async registerDevice(
    userId: string,
    d: Pick<LicensedDevice, "hwid" | "device_name" | "platform" | "arch" | "app_version">,
  ): Promise<{ device: LicensedDevice; created: boolean } | "banned" | "limit"> {
    return this.db.tx(async (sql) => {
      const [banned] = await sql.query("SELECT 1 FROM banned_hwids WHERE hwid = $1", [d.hwid]);
      if (banned) return "banned";
      const sub = await this.getSubscription(userId, sql);
      // Row lock, so parallel registrations cannot exceed the plan's limit
      await sql.query("SELECT 1 FROM subscriptions WHERE user_id = $1 FOR UPDATE", [userId]);
      const [existing] = await sql.query<LicensedDevice>(
        `UPDATE devices SET last_seen_at = now(), app_version = $3
         WHERE user_id = $1 AND hwid = $2 AND status = 'active' RETURNING *`,
        [userId, d.hwid, d.app_version],
      );
      if (existing) return { device: existing, created: false };
      const [{ n }] = await sql.query<{ n: number }>(
        "SELECT count(*)::int AS n FROM devices WHERE user_id = $1 AND status = 'active'",
        [userId],
      );
      if (n >= sub.max_workstations) return "limit";
      const [device] = await sql.query<LicensedDevice>(
        `INSERT INTO devices (id, user_id, hwid, device_name, platform, arch, app_version)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [newId("dev"), userId, d.hwid, d.device_name, d.platform, d.arch, d.app_version],
      );
      return { device, created: true };
    });
  }

  /** Pass `userId` to only revoke a device that belongs to that user. */
  async revokeDevice(id: string, userId?: string): Promise<LicensedDevice | undefined> {
    const rows = await this.db.query<LicensedDevice>(
      `UPDATE devices SET status = CASE WHEN status = 'banned' THEN status ELSE 'revoked' END
       WHERE id = $1 AND ($2::text IS NULL OR user_id = $2) RETURNING *`,
      [id, userId ?? null],
    );
    return rows[0];
  }

  async listBannedHwids(): Promise<string[]> {
    return (await this.db.query<{ hwid: string }>("SELECT hwid FROM banned_hwids ORDER BY hwid")).map((r) => r.hwid);
  }

  async banHwid(hwid: string): Promise<void> {
    await this.db.tx(async (sql) => {
      await sql.query("INSERT INTO banned_hwids (hwid) VALUES ($1) ON CONFLICT DO NOTHING", [hwid]);
      await sql.query("UPDATE devices SET status = 'banned' WHERE hwid = $1", [hwid]);
    });
  }

  async unbanHwid(hwid: string): Promise<void> {
    await this.db.query("DELETE FROM banned_hwids WHERE hwid = $1", [hwid]);
  }

  // Telemetry

  async quotaTelemetry() {
    const [{ total }] = await this.db.query<{ total: number }>(
      `SELECT coalesce(sum(used_quota_credits), 0)::int AS total FROM subscriptions
       WHERE quota_month = date_trunc('month', now())`,
    );
    const events = await this.db.query(
      "SELECT user_id, credits, action, created_at FROM quota_events ORDER BY id DESC LIMIT 50",
    );
    return { total_used_credits: total, recent_events: events.reverse() };
  }

  async activityTelemetry() {
    const [counts] = await this.db.query<{ active_subscriptions: number; active_devices: number }>(
      `SELECT
         (SELECT count(*)::int FROM subscriptions WHERE plan <> 'free' AND renews_at > now()) AS active_subscriptions,
         (SELECT count(*)::int FROM devices WHERE status = 'active') AS active_devices`,
    );
    return counts;
  }
}
