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
          <h2 className="font-eurostile text-base font-bold uppercase text-white">01. Quyền sở hữu nội dung đầu ra</h2>
          <p className="mt-3 text-sm leading-relaxed text-white/70">
            Bạn giữ 100% quyền sở hữu và quyền khai thác thương mại đối với kịch bản, timeline và video MP4 xuất ra từ máy trạm của bạn. Erlang Shen không thu phí bản quyền (0% royalty) trên sản phẩm hoàn chỉnh.
          </p>
        </section>

        <section className="border border-white/20 bg-[#050505] p-7">
          <h2 className="font-eurostile text-base font-bold uppercase text-white">
            02. Biểu phí, giới hạn máy trạm &amp; độ phân giải xuất
          </h2>
          <div className="mt-4 overflow-x-auto border border-white/15">
            <table className="w-full min-w-[520px] border-collapse text-left font-mono-tech text-xs">
              <thead>
                <tr className="border-b border-white/15 bg-black text-white/70 uppercase">
                  <th className="p-3">Gói</th>
                  <th className="p-3">Giá tháng</th>
                  <th className="p-3">Giá năm</th>
                  <th className="p-3">Workstations</th>
                  <th className="p-3">AI Credits</th>
                  <th className="p-3">Export Max</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-white">
                {tiers.map((t) => (
                  <tr key={t}>
                    <td className="p-3 uppercase font-bold">{t}</td>
                    <td className="p-3">{PLAN_CATALOG[t].monthlyPriceLabel}</td>
                    <td className="p-3">{PLAN_CATALOG[t].annualTotalPriceLabel}</td>
                    <td className="p-3">{PLAN_ENTITLEMENTS[t].maxWorkstations}</td>
                    <td className="p-3">{PLAN_ENTITLEMENTS[t].monthlyQuotaCredits.toLocaleString("vi-VN")}</td>
                    <td className="p-3 text-[#10b981]">{PLAN_ENTITLEMENTS[t].maxExportResolution.toUpperCase()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-white/55">
            Gói Free cho phép trải nghiệm thử nghiệm kịch bản và tách cảnh cục bộ (giới hạn 100 AI credits/tháng, chưa bao gồm xuất MP4 và Vbee Neural Voiceover).
          </p>
        </section>

        <section className="border border-white/20 bg-[#050505] p-7">
          <h2 className="font-eurostile text-base font-bold uppercase text-white">03. Sử dụng hợp lệ &amp; Thu hồi HWID</h2>
          <p className="mt-3 text-sm leading-relaxed text-white/70">
            Người dùng không được chia sẻ tài khoản vượt quá số máy trạm quy định, tìm cách giả mạo mã HWID hoặc lạm dụng API Gateway. Hệ thống có quyền khóa tạm thời HWID vi phạm và hỗ trợ gỡ khóa qua Admin Console sau khi xác minh.
          </p>
        </section>

        <section className="border border-white/20 bg-[#050505] p-7">
          <h2 className="font-eurostile text-base font-bold uppercase text-white">04. Giới hạn trách nhiệm</h2>
          <p className="mt-3 text-sm leading-relaxed text-white/70">
            Trong phạm vi pháp luật cho phép, tổng trách nhiệm bồi thường của Erlang Shen đối với mọi khiếu nại liên quan đến dịch vụ không vượt quá tổng phí bạn đã thanh toán trong 12 tháng liền kề.
          </p>
        </section>
      </div>
    </div>
  );
}
