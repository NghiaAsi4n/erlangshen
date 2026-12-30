"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PLAN_CATALOG, type BillingCycle, type PaidPlanTier } from "@erlangshen/contracts";
import { Check } from "lucide-react";
import { api, getAccessToken } from "@/lib/api";

const TIERS: PaidPlanTier[] = ["plus", "pro", "ultra"];

export default function PricingPage() {
  const router = useRouter();
  const [cycle, setCycle] = useState<BillingCycle>("annual");
  const [busy, setBusy] = useState<PaidPlanTier | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function selectPlan(tier: PaidPlanTier) {
    if (!getAccessToken()) {
      router.push(`/login?next=/pricing`);
      return;
    }
    setBusy(tier);
    setMsg(null);
    try {
      await api.updateSubscription(tier, cycle);
      setMsg(`Đã kích hoạt gói ${tier.toUpperCase()} (${cycle === "annual" ? "Theo năm" : "Theo tháng"}).`);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Không thể cập nhật gói cước.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-6 pb-24 pt-28">
      <div className="text-center">
        <p className="font-mono-tech text-xs uppercase tracking-[0.25em] text-white/55">Pricing</p>
        <h1 className="mt-2 font-eurostile-extended text-3xl font-bold uppercase tracking-[0.08em] text-white sm:text-4xl">
          Chọn gói Erlang Shen Studio
        </h1>
        <p className="mt-3 text-sm text-white/60">
          Chạy local-first trên máy trạm của bạn. Mở khóa Desktop Workstation, AI Script Quota và Vbee Voiceover.
        </p>

        <div className="mt-8 inline-flex border border-white/25 bg-black p-1">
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
      </div>

      {msg && (
        <div className="mx-auto mt-6 max-w-xl border border-white/30 bg-white/10 px-4 py-3 text-center text-xs text-white">
          {msg}
        </div>
      )}

      <div className="mt-12 grid gap-6 md:grid-cols-3">
        {TIERS.map((tier) => {
          const p = PLAN_CATALOG[tier];
          const featured = tier === "pro";
          return (
            <div
              key={tier}
              className={`flex flex-col justify-between border p-7 ${
                featured ? "border-white bg-white/[0.04]" : "border-white/20 bg-black"
              }`}
            >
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
                  {p.regularPriceLabel} / tháng
                </p>
                {cycle === "annual" && (
                  <p className="mt-1 text-xs text-white/70">Thanh toán {p.annualTotalPriceLabel} / năm</p>
                )}

                <ul className="mt-6 space-y-2.5 text-sm text-white/80">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-white" />
                    Tối đa {p.maxWorkstations} Desktop Workstation (HWID)
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-white" />
                    {p.monthlyQuotaCredits.toLocaleString("vi-VN")} AI Credits / tháng
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-white" />
                    Local ASR &amp; FFmpeg Timeline Export
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-white" />
                    Giọng đọc Vbee &amp; Edge-TTS
                  </li>
                </ul>
              </div>

              <button
                type="button"
                disabled={busy === tier}
                onClick={() => selectPlan(tier)}
                className={`mt-8 w-full border py-3 font-eurostile text-xs font-bold uppercase tracking-[0.2em] transition ${
                  featured
                    ? "border-white bg-white text-black hover:bg-neutral-200"
                    : "border-white/30 bg-transparent text-white hover:border-white hover:bg-white hover:text-black"
                }`}
              >
                {busy === tier ? "Đang xử lý..." : `Chọn gói ${tier.toUpperCase()}`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
