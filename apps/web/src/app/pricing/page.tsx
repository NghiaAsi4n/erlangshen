"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  PLAN_CATALOG,
  PLAN_ENTITLEMENTS,
  type BillingCycle,
  type CheckoutOrderRecord,
  type PaidPlanTier,
} from "@erlangshen/contracts";
import { Check, Copy, Minus, QrCode, X } from "lucide-react";
import { EditorialHeader } from "@/components/EditorialHeader";
import { api, getAccessToken } from "@/lib/api";

const TIERS: PaidPlanTier[] = ["plus", "pro", "ultra"];

const MATRIX_ROWS: Array<{
  label: string;
  render: (tier: PaidPlanTier) => string | boolean;
}> = [
  { label: "Phân tích video & tách cảnh tự động (FFmpeg / scdet)", render: (t) => PLAN_ENTITLEMENTS[t].analyseScenes },
  { label: "Sinh kịch bản AI theo tone, ngôn ngữ & thời lượng", render: (t) => PLAN_ENTITLEMENTS[t].scriptGeneration },
  { label: "Nhập nguồn trực tiếp từ YouTube URL (yt-dlp)", render: (t) => PLAN_ENTITLEMENTS[t].youtubeIngest },
  { label: "Giọng đọc Edge-TTS cơ bản (Việt / Anh)", render: (t) => PLAN_ENTITLEMENTS[t].edgeTtsVoiceover },
  { label: "Giọng đọc Vbee Neural cao cấp đồng bộ cảnh", render: (t) => PLAN_ENTITLEMENTS[t].vbeeVoiceover },
  { label: "Chỉnh sửa & sắp xếp lại timeline đa cảnh", render: (t) => PLAN_ENTITLEMENTS[t].timelineEdit },
  { label: "Tăng tốc GPU (NVENC / VideoToolbox / VA-API)", render: (t) => PLAN_ENTITLEMENTS[t].hardwareAcceleration },
  {
    label: "Độ phân giải xuất MP4 cục bộ tối đa",
    render: (t) => (PLAN_ENTITLEMENTS[t].mp4Export ? PLAN_ENTITLEMENTS[t].maxExportResolution.toUpperCase() : false),
  },
  { label: "Số máy trạm Desktop (HWID) đồng thời", render: (t) => `${PLAN_ENTITLEMENTS[t].maxWorkstations} máy` },
  {
    label: "AI Credits / tháng",
    render: (t) => PLAN_ENTITLEMENTS[t].monthlyQuotaCredits.toLocaleString("vi-VN"),
  },
  { label: "Số dự án .esproj lưu trữ", render: (t) => `${PLAN_ENTITLEMENTS[t].maxProjects} dự án` },
  { label: "Hỗ trợ ưu tiên & onboarding studio", render: (t) => PLAN_ENTITLEMENTS[t].prioritySupport },
];

export default function PricingPage() {
  const router = useRouter();
  const [cycle, setCycle] = useState<BillingCycle>("annual");
  const [busy, setBusy] = useState<PaidPlanTier | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [activeOrder, setActiveOrder] = useState<CheckoutOrderRecord | null>(null);
  const [sandboxMode, setSandboxMode] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  async function openCheckout(tier: PaidPlanTier) {
    if (!getAccessToken()) {
      router.push(`/login?next=/pricing`);
      return;
    }
    setBusy(tier);
    setMsg(null);
    setError(null);
    try {
      const res = await api.createCheckoutOrder(tier, cycle);
      setActiveOrder(res.order);
      setSandboxMode(Boolean(res.sandbox_mode));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tạo đơn thanh toán QR.");
    } finally {
      setBusy(null);
    }
  }

  async function confirmOrder() {
    if (!activeOrder) return;
    setConfirming(true);
    setError(null);
    try {
      const res = await api.confirmCheckoutOrder(activeOrder.id);
      setActiveOrder(res.order);
      setMsg(
        `Đã kích hoạt gói ${res.subscription.plan.toUpperCase()} (${res.subscription.billing_cycle === "annual" ? "Theo năm" : "Theo tháng"}).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể xác nhận thanh toán.");
    } finally {
      setConfirming(false);
    }
  }

  async function cancelOrder() {
    if (!activeOrder) return;
    try {
      await api.cancelCheckoutOrder(activeOrder.id);
    } catch {
      // ignore
    }
    setActiveOrder(null);
  }

  function copyTransferCode(code: string) {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  }

  return (
    <div className="mx-auto max-w-6xl px-6 pb-24 pt-28">
      <EditorialHeader
        eyebrow="PRICING // VIETQR CHECKOUT"
        title="Bảng giá minh bạch"
        description="Chạy local-first trên máy trạm của bạn. Giá niêm yết rõ ràng — không phí ẩn, không tự động tăng giá ngoài thông báo."
        meta="VND · MONTHLY / ANNUAL (-20%)"
      />

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex border border-white/25 bg-black p-1">
          <button
            type="button"
            onClick={() => setCycle("monthly")}
            className={`px-5 py-2 font-eurostile text-xs font-semibold uppercase tracking-[0.15em] transition ${
              cycle === "monthly" ? "bg-white text-black" : "text-white/70 hover:text-white"
            }`}
          >
            Hàng tháng
          </button>
          <button
            type="button"
            onClick={() => setCycle("annual")}
            className={`px-5 py-2 font-eurostile text-xs font-semibold uppercase tracking-[0.15em] transition ${
              cycle === "annual" ? "bg-white text-black" : "text-white/70 hover:text-white"
            }`}
          >
            Hàng năm (-20%)
          </button>
        </div>
        <span className="font-mono-tech text-[11px] uppercase tracking-[0.18em] text-white/50">
          Thanh toán VietQR · Kích hoạt tự động
        </span>
      </div>

      {msg && (
        <div className="mt-6 border border-[#10b981]/40 bg-[#10b981]/10 px-4 py-3 font-mono-tech text-xs text-[#10b981]">
          {msg}
        </div>
      )}
      {error && (
        <div className="mt-6 border border-red-400/35 bg-red-500/10 px-4 py-3 font-mono-tech text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Plan Cards */}
      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {TIERS.map((tier) => {
          const p = PLAN_CATALOG[tier];
          const ent = PLAN_ENTITLEMENTS[tier];
          const featured = tier === "pro";
          return (
            <div
              key={tier}
              className={`relative flex flex-col justify-between border p-7 ${
                featured ? "border-white bg-white/[0.04]" : "border-white/20 bg-[#050505]"
              }`}
            >
              {featured && (
                <span aria-hidden="true" className="absolute -top-[3px] left-6 size-[5px] bg-[#10b981]" />
              )}
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-eurostile-extended text-lg font-bold uppercase text-white">{tier}</span>
                  {featured && (
                    <span className="bg-white px-2.5 py-0.5 font-mono-tech text-[10px] font-bold text-black">
                      POPULAR
                    </span>
                  )}
                </div>

                <div className="mt-5 flex items-baseline gap-2">
                  <span className="whitespace-nowrap text-3xl font-bold text-white">
                    {cycle === "annual" ? p.annualPriceLabel : p.monthlyPriceLabel}
                  </span>
                  <span className="whitespace-nowrap text-xs text-white/55">/ tháng</span>
                </div>
                <p className="mt-1 font-mono-tech text-xs text-white/40 line-through">
                  Giá gốc {cycle === "annual" ? p.annualRegularPriceLabel + " / năm" : p.regularPriceLabel + " / tháng"}
                </p>
                <p className="mt-1 font-mono-tech text-[11px] text-white/65">
                  {cycle === "annual"
                    ? `Thanh toán ${p.annualTotalPriceLabel} / năm`
                    : `Gia hạn ${p.monthlyPriceLabel} / tháng`}
                </p>

                <ul className="mt-6 space-y-2.5 text-sm text-white/80">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#10b981]" />
                    Tối đa {ent.maxWorkstations} Desktop Workstation (HWID)
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#10b981]" />
                    {ent.monthlyQuotaCredits.toLocaleString("vi-VN")} AI Credits / tháng
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#10b981]" />
                    Export MP4 tối đa {ent.maxExportResolution.toUpperCase()}
                  </li>
                  <li className="flex items-center gap-2">
                    {ent.vbeeVoiceover ? (
                      <Check className="h-4 w-4 text-[#10b981]" />
                    ) : (
                      <Minus className="h-4 w-4 text-white/30" />
                    )}
                    <span className={ent.vbeeVoiceover ? "" : "text-white/40"}>
                      Vbee Neural Voiceover {ent.vbeeVoiceover ? "" : "(chỉ Pro / Ultra)"}
                    </span>
                  </li>
                </ul>
              </div>

              <button
                type="button"
                disabled={busy === tier}
                onClick={() => openCheckout(tier)}
                className={`mt-8 inline-flex w-full items-center justify-center gap-2 border py-3 font-eurostile text-xs font-bold uppercase tracking-[0.2em] transition ${
                  featured
                    ? "border-white bg-white text-black hover:bg-neutral-200"
                    : "border-white/30 bg-transparent text-white hover:border-white hover:bg-white hover:text-black"
                }`}
              >
                <QrCode className="h-3.5 w-3.5" />
                {busy === tier ? "Đang tạo mã QR..." : `Thanh toán ${tier.toUpperCase()}`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Feature Matrix Table */}
      <section className="mt-16">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-eurostile-extended text-xl font-bold uppercase tracking-[0.08em] text-white">
            So sánh quyền lợi chi tiết
          </h2>
          <span className="font-mono-tech text-[11px] uppercase text-white/45">ENFORCED BY LICENSE SERVICE</span>
        </div>

        <div className="overflow-x-auto border border-white/20">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/20 bg-white/[0.03] font-eurostile uppercase tracking-[0.16em] text-white">
                <th className="p-4 font-semibold">Tính năng</th>
                <th className="p-4 text-center font-semibold">Plus</th>
                <th className="p-4 text-center font-semibold">Pro</th>
                <th className="p-4 text-center font-semibold">Ultra</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {MATRIX_ROWS.map((row) => (
                <tr key={row.label} className="hover:bg-white/[0.02]">
                  <td className="p-4 text-white/80">{row.label}</td>
                  {TIERS.map((tier) => {
                    const val = row.render(tier);
                    return (
                      <td key={tier} className="p-4 text-center font-mono-tech">
                        {val === true ? (
                          <Check className="mx-auto h-4 w-4 text-[#10b981]" aria-label="Included" />
                        ) : val === false ? (
                          <Minus className="mx-auto h-4 w-4 text-white/25" aria-label="Not included" />
                        ) : (
                          <span className="text-white">{val}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* VietQR Checkout Modal */}
      {activeOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
          <div className="w-full max-w-md border border-white/25 bg-[#050505] p-6">
            <div className="flex items-start justify-between border-b border-white/15 pb-3">
              <div>
                <p className="font-mono-tech text-[10px] uppercase tracking-[0.24em] text-[#10b981]">
                  VIETQR // ORDER {activeOrder.id.toUpperCase()}
                </p>
                <h3 className="mt-1 font-eurostile text-base font-bold uppercase text-white">
                  Thanh toán gói {activeOrder.plan.toUpperCase()} ({activeOrder.billing_cycle})
                </h3>
              </div>
              <button
                type="button"
                onClick={cancelOrder}
                className="border border-white/15 p-1 text-white/60 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {activeOrder.status === "paid" ? (
              <div className="space-y-4 py-8 text-center">
                <p className="font-mono-tech text-xs uppercase tracking-[0.2em] text-[#10b981]">
                  PAYMENT CONFIRMED
                </p>
                <p className="text-sm text-white/80">
                  Đơn hàng {activeOrder.transfer_code} đã được xác nhận và gói{" "}
                  <strong>{activeOrder.plan.toUpperCase()}</strong> đã kích hoạt!
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveOrder(null);
                    router.push("/portal");
                  }}
                  className="w-full border border-white bg-white py-2.5 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-black"
                >
                  Mở Studio Portal
                </button>
              </div>
            ) : (
              <div className="mt-5 space-y-4 text-xs">
                <div className="flex justify-center border border-white/15 bg-white p-3">
                  <img
                    src={activeOrder.qr_url}
                    alt={`VietQR ${activeOrder.transfer_code}`}
                    className="h-52 w-52 object-contain"
                  />
                </div>

                <div className="space-y-2 border border-white/15 bg-black p-4 font-mono-tech text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-white/50">Ngân hàng</span>
                    <span className="text-white">{activeOrder.bank_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/50">Số tài khoản</span>
                    <span className="text-white">{activeOrder.bank_account_no}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/50">Chủ tài khoản</span>
                    <span className="text-white">{activeOrder.bank_account_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/50">Số tiền</span>
                    <span className="text-sm font-bold text-[#10b981]">
                      {activeOrder.amount_vnd.toLocaleString("vi-VN")} đ
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <span className="text-white/50">Nội dung CK</span>
                    <button
                      type="button"
                      onClick={() => copyTransferCode(activeOrder.transfer_code)}
                      className="inline-flex items-center gap-1.5 font-bold text-white hover:text-[#10b981]"
                    >
                      {activeOrder.transfer_code}
                      <Copy className="h-3 w-3" />
                      {copiedCode && <span className="text-[9px] text-[#10b981]">COPIED</span>}
                    </button>
                  </div>
                </div>

                {sandboxMode && (
                  <button
                    type="button"
                    disabled={confirming}
                    onClick={confirmOrder}
                    className="w-full border border-[#10b981] bg-[#10b981] py-2.5 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-black hover:opacity-90 disabled:opacity-40"
                  >
                    {confirming ? "Đang xác nhận..." : "Xác nhận thanh toán (Dev Sandbox)"}
                  </button>
                )}

                <button
                  type="button"
                  onClick={cancelOrder}
                  className="w-full border border-white/20 py-2 font-mono-tech text-[11px] uppercase text-white/60 hover:text-white"
                >
                  Hủy đơn hàng
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
