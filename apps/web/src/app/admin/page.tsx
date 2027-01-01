"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  CheckoutOrderRecord,
  ContactMessage,
  FeedbackItem,
  LicensedDevice,
  UserProfile,
} from "@erlangshen/contracts";
import { Ban, CheckCircle, Mail, MessageSquare, Monitor, QrCode, ShieldAlert, Users } from "lucide-react";
import { AdminSystemSettings } from "@/components/AdminSystemSettings";
import { EditorialHeader } from "@/components/EditorialHeader";
import { api, getStoredUser } from "@/lib/api";

export default function AdminPage() {
  const router = useRouter();
  const [overview, setOverview] = useState<{
    total_users: number;
    total_devices: number;
    total_releases: number;
    orders_pending?: number;
    contacts_open?: number;
  } | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [devices, setDevices] = useState<LicensedDevice[]>([]);
  const [bannedHwids, setBannedHwids] = useState<string[]>([]);
  const [orders, setOrders] = useState<CheckoutOrderRecord[]>([]);
  const [contacts, setContacts] = useState<ContactMessage[]>([]);
  const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function loadAll() {
    try {
      const [ov, us, dv, ords, cnts, fb] = await Promise.all([
        api.adminOverview(),
        api.adminUsers(),
        api.adminDevices(),
        api.adminOrders().catch(() => ({ items: [] as CheckoutOrderRecord[] })),
        api.adminContacts().catch(() => ({ items: [] as ContactMessage[] })),
        api.adminFeedbacks(),
      ]);
      setOverview(ov);
      setUsers(us.items);
      setDevices(dv.items);
      setBannedHwids(dv.banned_hwids);
      setOrders(ords.items);
      setContacts(cnts.items);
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

  async function run(action: Promise<unknown>) {
    setError(null);
    try {
      await action;
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thực hiện được");
    }
  }

  const toggleBan = (hwid: string) =>
    run(bannedHwids.includes(hwid) ? api.adminUnbanHwid(hwid) : api.adminBanHwid(hwid));
  const approveOrder = (id: string) => run(api.adminApproveOrder(id));
  const markContactReplied = (id: string) => run(api.adminUpdateContact(id, "replied"));
  const resolveFeedback = (id: string) => run(api.adminUpdateFeedback(id, "resolved"));

  return (
    <div className="mx-auto max-w-6xl px-6 pb-24 pt-28">
      <EditorialHeader
        eyebrow="CONTROL PLANE // ADMIN"
        title="Admin Console"
        description="Quản lý người dùng, HWID máy trạm, duyệt thanh toán VietQR, ticket hỗ trợ và báo lỗi."
        meta="ROLE: ADMIN"
      />

      {error && (
        <div className="mt-6 border border-red-400/35 bg-red-500/10 p-4 font-mono-tech text-xs text-red-200">{error}</div>
      )}

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: "Users", val: overview?.total_users ?? 0, icon: Users },
          { label: "Devices", val: overview?.total_devices ?? 0, icon: Monitor },
          { label: "Banned HWID", val: bannedHwids.length, icon: ShieldAlert },
          { label: "Pending QR", val: overview?.orders_pending ?? 0, icon: QrCode },
          { label: "Open Tickets", val: overview?.contacts_open ?? 0, icon: Mail },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="border border-white/20 bg-[#050505] p-5">
              <div className="flex items-center justify-between font-mono-tech text-[10.5px] uppercase text-white/50">
                <span>{card.label}</span>
                <Icon className="h-3.5 w-3.5 text-[#10b981]" />
              </div>
              <div className="mt-2 font-mono-tech text-3xl font-bold text-white">{card.val}</div>
            </div>
          );
        })}
      </div>

      <AdminSystemSettings />

      {/* Orders */}
      <section className="mt-10 border border-white/20 bg-[#050505] p-6">
        <h2 className="flex items-center gap-2 font-eurostile text-sm font-semibold uppercase text-white">
          <QrCode className="h-4 w-4 text-[#10b981]" />
          VietQR Checkout Orders ({orders.length})
        </h2>
        <div className="mt-4 divide-y divide-white/10 text-xs">
          {orders.length === 0 ? (
            <p className="py-4 text-white/45">Chưa có đơn hàng VietQR nào.</p>
          ) : (
            orders.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="font-mono-tech font-medium text-white">
                    {o.transfer_code} · {o.plan.toUpperCase()} ({o.billing_cycle}) · {o.amount_vnd.toLocaleString("vi-VN")} đ
                  </div>
                  <div className="font-mono-tech text-[11px] text-white/50">
                    user: {o.user_id} · {o.status}
                  </div>
                </div>
                {o.status === "pending" && (
                  <button
                    type="button"
                    onClick={() => approveOrder(o.id)}
                    className="border border-[#10b981] bg-[#10b981]/15 px-3 py-1 font-mono-tech text-[11px] text-[#10b981]"
                  >
                    Approve &amp; Activate
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Users */}
      <section className="mt-8 border border-white/20 bg-[#050505] p-6">
        <h2 className="font-eurostile text-sm font-semibold uppercase text-white">Users ({users.length})</h2>
        <div className="mt-4 divide-y divide-white/10 text-xs">
          {users.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <div className="font-medium text-white">{u.email}</div>
                <div className="font-mono-tech text-[11px] text-white/50">
                  {u.id} · @{u.user_name ?? "unset"} · {u.workspace_mode ?? "none"}
                </div>
              </div>
              <span className="border border-white/20 px-2 py-0.5 font-mono-tech text-[10px] uppercase text-white">
                {u.role}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Devices & HWID Ban */}
      <section className="mt-8 border border-white/20 bg-[#050505] p-6">
        <h2 className="font-eurostile text-sm font-semibold uppercase text-white">
          Desktop Devices &amp; HWID Enforcement
        </h2>
        <div className="mt-4 divide-y divide-white/10 text-xs">
          {devices.map((d) => {
            const isBanned = bannedHwids.includes(d.hwid);
            return (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="font-medium text-white">{d.device_name}</div>
                  <div className="font-mono-tech text-[11px] text-white/50">
                    {d.platform} · user: {d.user_id} · HWID: {d.hwid}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleBan(d.hwid)}
                  className={`inline-flex items-center gap-1.5 border px-3 py-1.5 font-mono-tech text-[11px] ${
                    isBanned ? "border-[#10b981] text-[#10b981]" : "border-red-400/50 text-red-300"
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

      {/* Contact / Support Inbox */}
      <section className="mt-8 border border-white/20 bg-[#050505] p-6">
        <h2 className="flex items-center gap-2 font-eurostile text-sm font-semibold uppercase text-white">
          <Mail className="h-4 w-4 text-[#10b981]" />
          Contact &amp; Support Inbox ({contacts.length})
        </h2>
        <div className="mt-4 divide-y divide-white/10 text-xs">
          {contacts.length === 0 ? (
            <p className="py-4 text-white/45">Chưa có tin nhắn liên hệ nào.</p>
          ) : (
            contacts.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="font-medium text-white">
                    [{c.source.toUpperCase()}] {c.subject} — {c.name} ({c.email})
                  </div>
                  <p className="mt-1 text-white/60">{c.message}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-tech text-[10px] uppercase text-white/50">{c.status}</span>
                  {c.status === "open" && (
                    <button
                      type="button"
                      onClick={() => markContactReplied(c.id)}
                      className="border border-[#10b981] px-2.5 py-1 font-mono-tech text-[10px] text-[#10b981]"
                    >
                      Mark Replied
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Feedback */}
      <section className="mt-8 border border-white/20 bg-[#050505] p-6">
        <h2 className="flex items-center gap-2 font-eurostile text-sm font-semibold uppercase text-white">
          <MessageSquare className="h-4 w-4 text-[#10b981]" />
          User Feedback ({feedbacks.length})
        </h2>
        <div className="mt-4 divide-y divide-white/10 text-xs">
          {feedbacks.length === 0 ? (
            <p className="py-4 text-white/45">Chưa có phản hồi nào.</p>
          ) : (
            feedbacks.map((f) => (
              <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="font-medium text-white">
                    [{f.category.toUpperCase()} / {(f.scope ?? "web").toUpperCase()} / {(f.severity ?? "medium").toUpperCase()}]{" "}
                    {f.subject}
                  </div>
                  <p className="mt-1 text-white/60">{f.message}</p>
                  {f.email && <p className="mt-1 font-mono-tech text-[11px] text-white/50">{f.email}</p>}
                  {f.attachment_data_url && (
                    <img
                      src={f.attachment_data_url}
                      alt={f.attachment_name ?? "Ảnh đính kèm"}
                      className="mt-2 max-h-64 border border-white/15"
                    />
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-tech text-[10px] uppercase text-white/50">{f.status}</span>
                  {f.status !== "resolved" && (
                    <button
                      type="button"
                      onClick={() => resolveFeedback(f.id)}
                      className="inline-flex items-center gap-1 border border-[#10b981] px-2.5 py-1 font-mono-tech text-[10px] text-[#10b981]"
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
