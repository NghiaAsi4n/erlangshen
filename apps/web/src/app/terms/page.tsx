"use client";

import { PLAN_CATALOG, PLAN_ENTITLEMENTS } from "@erlangshen/contracts";
import { EditorialHeader } from "@/components/EditorialHeader";
import { useLang } from "@/lib/i18n";

export default function TermsPage() {
  const { t } = useLang();
  const tiers = ["plus", "pro", "ultra"] as const;

  return (
    <div className="mx-auto max-w-4xl px-6 pb-24 pt-28">
      <EditorialHeader
        eyebrow={t("CHÍNH SÁCH // ĐIỀU KHOẢN DỊCH VỤ", "POLICIES // TERMS OF SERVICE")}
        title={t("Điều khoản sử dụng", "Terms of Service")}
        description={t(
          "Hiệu lực từ tháng 12/2026 — toàn bộ giá, quota và giới hạn máy trạm được đồng bộ trực tiếp từ @erlangshen/contracts.",
          "Effective December 2026 — all pricing, quotas, and workstation limits are synced directly from @erlangshen/contracts.",
        )}
        meta="VERSION 1.0"
      />

      <div className="mt-12 space-y-6">
        <section className="border border-white/20 bg-[#050505] p-7">
          <h2 className="font-eurostile text-base font-bold uppercase text-white">{t("01. Quyền sở hữu nội dung đầu ra", "01. Ownership of your output")}</h2>
          <p className="mt-3 text-sm leading-relaxed text-white/70">
            {t(
              "Bạn giữ 100% quyền sở hữu và quyền khai thác thương mại đối với kịch bản, timeline và video MP4 xuất ra từ máy trạm của bạn. Erlang Shen không thu phí bản quyền (0% royalty) trên sản phẩm hoàn chỉnh.",
              "You keep full ownership and commercial rights to the scripts, timelines and MP4 videos you make. Erlang Shen takes no royalty on finished work.",
            )}
          </p>
        </section>

        <section className="border border-white/20 bg-[#050505] p-7">
          <h2 className="font-eurostile text-base font-bold uppercase text-white">
            {t("02. Biểu phí, giới hạn máy trạm & độ phân giải xuất", "02. Pricing, workstation limits & export resolution")}
          </h2>
          <div className="mt-4 overflow-x-auto border border-white/15">
            <table className="w-full min-w-[520px] border-collapse text-left font-mono-tech text-xs">
              <thead>
                <tr className="border-b border-white/15 bg-black text-white/70 uppercase">
                  <th className="p-3">{t("Gói", "Plan")}</th>
                  <th className="p-3">{t("Giá tháng", "Monthly")}</th>
                  <th className="p-3">{t("Giá năm", "Annual")}</th>
                  <th className="p-3">Workstations</th>
                  <th className="p-3">AI Credits</th>
                  <th className="p-3">Export Max</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-white">
                {tiers.map((tier) => (
                  <tr key={tier}>
                    <td className="p-3 uppercase font-bold">{tier}</td>
                    <td className="p-3">{PLAN_CATALOG[tier].monthlyPriceLabel}</td>
                    <td className="p-3">{PLAN_CATALOG[tier].annualTotalPriceLabel}</td>
                    <td className="p-3">{PLAN_ENTITLEMENTS[tier].maxWorkstations}</td>
                    <td className="p-3">{PLAN_ENTITLEMENTS[tier].monthlyQuotaCredits.toLocaleString("vi-VN")}</td>
                    <td className="p-3 text-[#10b981]">{PLAN_ENTITLEMENTS[tier].maxExportResolution.toUpperCase()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-white/55">
            {t(
              "Gói Free cho phép thử viết kịch bản và tách cảnh cục bộ (giới hạn 100 AI credits/tháng, chưa bao gồm xuất MP4, tải YouTube và Vbee Neural Voiceover).",
              "The Free plan covers trying out scripts and local scene detection (100 AI credits a month, without MP4 export, YouTube download or Vbee Neural Voiceover).",
            )}
          </p>
        </section>

        <section className="border border-white/20 bg-[#050505] p-7">
          <h2 className="font-eurostile text-base font-bold uppercase text-white">{t("03. Sử dụng hợp lệ & Thu hồi HWID", "03. Fair use & HWID revocation")}</h2>
          <p className="mt-3 text-sm leading-relaxed text-white/70">
            {t(
              "Người dùng không được chia sẻ tài khoản vượt quá số máy trạm quy định, tìm cách giả mạo mã HWID hoặc lạm dụng API Gateway. Hệ thống có quyền khóa tạm thời HWID vi phạm và hỗ trợ gỡ khóa qua Admin Console sau khi xác minh.",
              "Accounts may not be shared beyond their workstation limit, hardware ids may not be forged, and the API Gateway may not be abused. We may suspend an offending HWID and lift the suspension after a review.",
            )}
          </p>
        </section>

        <section className="border border-white/20 bg-[#050505] p-7">
          <h2 className="font-eurostile text-base font-bold uppercase text-white">{t("04. Giới hạn trách nhiệm", "04. Limitation of liability")}</h2>
          <p className="mt-3 text-sm leading-relaxed text-white/70">
            {t(
              "Trong phạm vi pháp luật cho phép, tổng trách nhiệm bồi thường của Erlang Shen đối với mọi khiếu nại liên quan đến dịch vụ không vượt quá tổng phí bạn đã thanh toán trong 12 tháng liền kề.",
              "To the extent the law allows, Erlang Shen's total liability for any claim about the service is limited to the fees you paid in the preceding 12 months.",
            )}
          </p>
        </section>
      </div>
    </div>
  );
}
