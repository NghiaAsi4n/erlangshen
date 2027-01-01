"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Laptop } from "lucide-react";
import { api, getAccessToken } from "@/lib/api";
import { useLang } from "@/lib/i18n";

function DesktopAuthInner() {
  const params = useSearchParams();
  const { t } = useLang();
  const flowId = (params.get("flow") ?? params.get("desktop_flow") ?? "").trim();

  const [flow, setFlow] = useState<{ device_name: string; platform: string; hwid: string; status: string } | null>(
    null,
  );
  const [answer, setAnswer] = useState<"approved" | "denied" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isLoggedIn = Boolean(getAccessToken());

  useEffect(() => {
    if (!flowId) return;
    api
      .getDesktopFlow(flowId)
      .then((res) => setFlow(res.flow))
      .catch((err) => setError(err instanceof Error ? err.message : t("Không tìm thấy phiên desktop", "Desktop request not found")));
  }, [flowId]);

  async function onAuthorize(approve: boolean) {
    setError(null);
    try {
      await api.authorizeDesktopFlow(flowId, approve);
      setAnswer(approve ? "approved" : "denied");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Ủy quyền thất bại", "Could not save your answer"));
    }
  }

  return (
    <div className="mx-auto flex min-h-[82vh] max-w-lg items-center px-6 pb-20 pt-28">
      <div className="w-full border border-white/25 bg-[#050505] p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center border border-white/25 bg-black text-[#10b981]">
          <Laptop className="h-6 w-6" />
        </div>
        <p className="mt-4 font-mono-tech text-[10px] uppercase tracking-[0.26em] text-[#10b981]">
          DESKTOP PAIRING // HWID
        </p>
        <h1 className="mt-2 font-eurostile-extended text-2xl font-bold uppercase text-white">
          {t("Ghép nối Desktop", "Pair Desktop")}
        </h1>

        {!flowId ? (
          <p className="mt-4 text-xs leading-relaxed text-white/60">
            {t("Hãy bấm đăng nhập trong ứng dụng Erlang Shen Desktop để bắt đầu.", "Start by signing in from the Erlang Shen Desktop app.")}
          </p>
        ) : answer === "denied" ? (
          <p role="status" className="mt-6 border border-white/20 p-5 text-sm text-white/75">
            {t("Đã từ chối. Ứng dụng desktop không được đăng nhập vào tài khoản của bạn.", "Denied. The desktop app was not signed in to your account.")}
          </p>
        ) : answer === "approved" ? (
          <div className="mt-6 space-y-2 border border-[#10b981]/40 bg-[#10b981]/10 p-5 text-[#10b981]">
            <CheckCircle2 className="mx-auto h-7 w-7" />
            <p className="text-sm font-medium">{t("Đã xác nhận! Bạn có thể quay lại ứng dụng Erlang Shen Desktop.", "Approved! You can return to Erlang Shen Desktop.")}</p>
          </div>
        ) : !isLoggedIn ? (
          <div className="mt-6">
            <p className="text-xs text-white/60">{t("Hãy đăng nhập trước khi cho phép thiết bị này.", "Sign in before approving this device.")}</p>
            <Link
              href={`/login?next=${encodeURIComponent(`/desktop-auth?flow=${flowId}`)}`}
              className="mt-5 inline-flex border border-white bg-white px-6 py-3 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-black"
            >
              {t("Đăng nhập để tiếp tục", "Sign in to continue")}
            </Link>
          </div>
        ) : flow ? (
          <div className="mt-6 space-y-4">
            <div className="space-y-1.5 border border-white/15 bg-black p-4 text-left font-mono-tech text-xs text-white/75">
              <div>Device: <span className="text-white">{flow.device_name}</span></div>
              <div>Platform: <span className="text-white">{flow.platform}</span></div>
              <div className="truncate">HWID: <span className="text-[#10b981]">{flow.hwid}</span></div>
              <div>Status: <span className="text-white">{flow.status}</span></div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => onAuthorize(false)}
                className="flex-1 border border-white/25 py-3 font-eurostile text-xs font-semibold uppercase tracking-[0.16em] text-white/70 hover:border-white hover:text-white"
              >
                {t("Từ chối", "Deny")}
              </button>
              <button
                type="button"
                onClick={() => onAuthorize(true)}
                className="flex-1 border border-white bg-white py-3 font-eurostile text-xs font-bold uppercase tracking-[0.16em] text-black hover:bg-neutral-200"
              >
                {t("Cho phép", "Allow")}
              </button>
            </div>
          </div>
        ) : null}

        {error && <p className="mt-4 border border-red-400/35 bg-red-500/10 p-2.5 text-xs text-red-200">{error}</p>}
      </div>
    </div>
  );
}

export default function DesktopAuthPage() {
  return (
    <Suspense fallback={null}>
      <DesktopAuthInner />
    </Suspense>
  );
}
