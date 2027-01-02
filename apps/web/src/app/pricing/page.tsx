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
import { useLang } from "@/lib/i18n";
import { useVbeeReady } from "@/lib/useVbeeReady";

const TIERS: PaidPlanTier[] = ["plus", "pro", "ultra"];

const MATRIX_ROWS: Array<{
  labelVi: string;
  labelEn: string;
  render: (tier: PaidPlanTier, lang: "vi" | "en") => string | boolean;
  needsVbee?: boolean;
}> = [
  {
    labelVi: "Phân tích video & tách cảnh tự động (FFmpeg / scdet)",
    labelEn: "Automated video analysis & scene breakdown (FFmpeg / scdet)",
    render: (t) => PLAN_ENTITLEMENTS[t].analyseScenes,
  },
  {
    labelVi: "Sinh kịch bản AI theo tone, ngôn ngữ & thời lượng",
    labelEn: "AI script generation with tone, language & target length",
    render: (t) => PLAN_ENTITLEMENTS[t].scriptGeneration,
  },
  {
    labelVi: "Nhập nguồn trực tiếp từ YouTube URL (yt-dlp)",
    labelEn: "Direct YouTube URL metadata & chapter ingest (yt-dlp)",
    render: (t) => PLAN_ENTITLEMENTS[t].youtubeIngest,
  },
  {
    labelVi: "Giọng đọc Edge-TTS cơ bản (Việt / Anh)",
    labelEn: "Edge-TTS narration (Vietnamese / English)",
    render: (t) => PLAN_ENTITLEMENTS[t].edgeTtsVoiceover,
  },
  {
    labelVi: "Giọng đọc Vbee Neural cao cấp đồng bộ cảnh",
    labelEn: "Vbee Neural voiceover aligned to every scene",
    render: (t) => PLAN_ENTITLEMENTS[t].vbeeVoiceover,
    needsVbee: true,
  },
  {
    labelVi: "Chỉnh sửa & sắp xếp lại timeline đa cảnh",
    labelEn: "Multi-scene timeline editing & clip reordering",
    render: (t) => PLAN_ENTITLEMENTS[t].timelineEdit,
  },
  {
    labelVi: "Tăng tốc GPU (NVENC / VideoToolbox / VA-API)",
    labelEn: "Hardware GPU encoding (NVENC / VideoToolbox / VA-API)",
    render: (t) => PLAN_ENTITLEMENTS[t].hardwareAcceleration,
  },
  {
    labelVi: "Độ phân giải xuất MP4 cục bộ tối đa",
    labelEn: "Maximum local MP4 export resolution",
    render: (t) => (PLAN_ENTITLEMENTS[t].mp4Export ? PLAN_ENTITLEMENTS[t].maxExportResolution.toUpperCase() : false),
  },
  {
    labelVi: "Số máy trạm Desktop (HWID) đồng thời",
    labelEn: "Authorized Desktop Workstations (HWID)",
    render: (t, lang) => `${PLAN_ENTITLEMENTS[t].maxWorkstations} ${lang === "vi" ? "máy" : "seats"}`,
  },
  {
    labelVi: "AI Credits / tháng",
    labelEn: "Monthly AI Credits",
    render: (t, lang) => PLAN_ENTITLEMENTS[t].monthlyQuotaCredits.toLocaleString(lang === "vi" ? "vi-VN" : "en-US"),
  },
  {
    labelVi: "Số dự án .esproj lưu trữ",
    labelEn: "Saved .esproj Projects",
    render: (t, lang) => `${PLAN_ENTITLEMENTS[t].maxProjects} ${lang === "vi" ? "dự án" : "projects"}`,
  },
  {
    labelVi: "Hỗ trợ ưu tiên & onboarding studio",
    labelEn: "Priority studio support & onboarding",
    render: (t) => PLAN_ENTITLEMENTS[t].prioritySupport,
  },
];

export default function PricingPage() {
  const router = useRouter();
  const { lang, t } = useLang();
  const vbeeReady = useVbeeReady();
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
      setError(err instanceof Error ? err.message : t("Không thể tạo đơn thanh toán QR.", "Could not create the QR order."));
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
        t(
          `Đã kích hoạt gói ${res.subscription.plan.toUpperCase()} (${res.subscription.billing_cycle === "annual" ? "Theo năm" : "Theo tháng"}).`,
          `${res.subscription.plan.toUpperCase()} is active (${res.subscription.billing_cycle}).`,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Không thể xác nhận thanh toán.", "Could not confirm the payment."));
    } finally {
      setConfirming(false);
    }
  }

  async function cancelOrder() {
    if (!activeOrder) return;
    setError(null);
    try {
      await api.cancelCheckoutOrder(activeOrder.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Không thể hủy đơn.", "Could not cancel the order."));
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
        eyebrow={t("BẢNG GIÁ // THANH TOÁN VIETQR", "PRICING // VIETQR CHECKOUT")}
        title={t("Bảng giá minh bạch", "Transparent Pricing")}
        description={t(
          "Chạy local-first trên máy trạm của bạn. Giá niêm yết rõ ràng — không phí ẩn, không tự động tăng giá ngoài thông báo.",
          "Runs local-first on your workstation. Clear rates with no hidden fees or surprise renewal hikes.",
        )}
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
            {t("Hàng tháng", "Monthly")}
          </button>
          <button
            type="button"
            onClick={() => setCycle("annual")}
            className={`px-5 py-2 font-eurostile text-xs font-semibold uppercase tracking-[0.15em] transition ${
              cycle === "annual" ? "bg-white text-black" : "text-white/70 hover:text-white"
            }`}
          >
            {t("Hàng năm (-20%)", "Annual (-20%)")}
          </button>
        </div>
        <span className="font-mono-tech text-[11px] uppercase tracking-[0.18em] text-white/50">
          {t("Thanh toán VietQR · Admin duyệt đơn", "VietQR Transfer · Activated After Review")}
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
                  <span className="whitespace-nowrap text-xs text-white/55">{t("/ tháng", "/ month")}</span>
                </div>
                <p className="mt-1 font-mono-tech text-xs text-white/40 line-through">
                  {t("Giá gốc", "Regular")}{" "}
                  {cycle === "annual"
                    ? `${p.annualRegularPriceLabel} ${t("/ năm", "/ year")}`
                    : `${p.regularPriceLabel} ${t("/ tháng", "/ month")}`}
                </p>
                <p className="mt-1 font-mono-tech text-[11px] text-white/65">
                  {cycle === "annual"
                    ? t(`Thanh toán ${p.annualTotalPriceLabel} / năm`, `Billed ${p.annualTotalPriceLabel} / year`)
                    : t(`Gia hạn ${p.monthlyPriceLabel} / tháng`, `Renews at ${p.monthlyPriceLabel} / month`)}
                </p>

                <ul className="mt-6 space-y-2.5 text-sm text-white/80">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#10b981]" />
                    {t(`Tối đa ${ent.maxWorkstations} Desktop Workstation (HWID)`, `Up to ${ent.maxWorkstations} Desktop Workstations (HWID)`)}
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#10b981]" />
                    {ent.monthlyQuotaCredits.toLocaleString(lang === "vi" ? "vi-VN" : "en-US")} {t("AI Credits / tháng", "AI Credits / month")}
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#10b981]" />
                    {t(`Xuất MP4 tối đa ${ent.maxExportResolution.toUpperCase()}`, `Export MP4 up to ${ent.maxExportResolution.toUpperCase()}`)}
                  </li>
                  <li className="flex items-center gap-2">
                    {ent.vbeeVoiceover && vbeeReady ? (
                      <Check className="h-4 w-4 text-[#10b981]" />
                    ) : (
                      <Minus className="h-4 w-4 text-white/30" />
                    )}
                    <span className={ent.vbeeVoiceover && vbeeReady ? "" : "text-white/40"}>
                      Vbee Neural Voiceover {!ent.vbeeVoiceover ? t("(chỉ Pro / Ultra)", "(Pro / Ultra only)") : vbeeReady ? "" : t("(sắp có)", "(coming soon)")}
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
                {busy === tier
                  ? t("Đang tạo mã QR...", "Creating QR order...")
                  : t(`Thanh toán ${tier.toUpperCase()}`, `Purchase ${tier.toUpperCase()}`)}
              </button>
            </div>
          );
        })}
      </div>

      {/* Feature Matrix Table */}
      <section className="mt-16">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-eurostile-extended text-xl font-bold uppercase tracking-[0.08em] text-white">
            {t("So sánh quyền lợi chi tiết", "Feature Comparison")}
          </h2>
          <span className="font-mono-tech text-[11px] uppercase text-white/45">
            {t("KIỂM SOÁT BỞI LICENSE SERVICE", "ENFORCED BY LICENSE SERVICE")}
          </span>
        </div>

        <div className="overflow-x-auto border border-white/20">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/20 bg-white/[0.03] font-eurostile uppercase tracking-[0.16em] text-white">
                <th className="p-4 font-semibold">{t("Tính năng", "Feature")}</th>
                <th className="p-4 text-center font-semibold">Plus</th>
                <th className="p-4 text-center font-semibold">Pro</th>
                <th className="p-4 text-center font-semibold">Ultra</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {MATRIX_ROWS.map((row) => (
                <tr key={row.labelEn} className="hover:bg-white/[0.02]">
                  <td className="p-4 text-white/80">{t(row.labelVi, row.labelEn)}</td>
                  {TIERS.map((tier) => {
                    const included = row.render(tier, lang);
                    const val = included === true && row.needsVbee && !vbeeReady ? t("Sắp có", "Coming soon") : included;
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
                  {t("Thanh toán gói", "Pay for")} {activeOrder.plan.toUpperCase()} ({activeOrder.billing_cycle})
                </h3>
              </div>
              <button
                type="button"
                // Closing keeps the order: the customer may have paid already
                onClick={() => setActiveOrder(null)}
                aria-label={t("Đóng", "Close")}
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
                  {t(
                    `Đơn hàng ${activeOrder.transfer_code} đã được xác nhận và gói ${activeOrder.plan.toUpperCase()} đã kích hoạt!`,
                    `Order ${activeOrder.transfer_code} is confirmed and ${activeOrder.plan.toUpperCase()} is active!`,
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveOrder(null);
                    router.push("/portal");
                  }}
                  className="w-full border border-white bg-white py-2.5 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-black"
                >
                  {t("Mở Studio Portal", "Open Studio Portal")}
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
                    <span className="text-white/50">{t("Ngân hàng", "Bank")}</span>
                    <span className="text-white">{activeOrder.bank_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/50">{t("Số tài khoản", "Account number")}</span>
                    <span className="text-white">{activeOrder.bank_account_no}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/50">{t("Chủ tài khoản", "Account name")}</span>
                    <span className="text-white">{activeOrder.bank_account_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/50">{t("Số tiền", "Amount")}</span>
                    <span className="text-sm font-bold text-[#10b981]">
                      {activeOrder.amount_vnd.toLocaleString("vi-VN")} đ
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <span className="text-white/50">{t("Nội dung CK", "Transfer note")}</span>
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

                <p className="leading-relaxed text-white/60">
                  {t(
                    "Chuyển khoản xong, bạn có thể đóng cửa sổ này. Admin đối chiếu nội dung chuyển khoản rồi kích hoạt gói; xem trạng thái đơn trong Portal → Orders.",
                    "You can close this window after the transfer. An admin checks the transfer note and activates the plan; follow the order in Portal → Orders.",
                  )}
                </p>

                {sandboxMode && (
                  <button
                    type="button"
                    disabled={confirming}
                    onClick={confirmOrder}
                    className="w-full border border-[#10b981] bg-[#10b981] py-2.5 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-black hover:opacity-90 disabled:opacity-40"
                  >
                    {confirming ? t("Đang xác nhận...", "Confirming...") : t("Xác nhận thanh toán (Dev Sandbox)", "Confirm payment (Dev Sandbox)")}
                  </button>
                )}

                <button
                  type="button"
                  onClick={cancelOrder}
                  className="w-full border border-white/20 py-2 font-mono-tech text-[11px] uppercase text-white/60 hover:text-white"
                >
                  {t("Hủy đơn hàng", "Cancel order")}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
