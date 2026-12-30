"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Laptop, CheckCircle2 } from "lucide-react";
import { api, getAccessToken } from "@/lib/api";

function DesktopAuthInner() {
  const params = useSearchParams();
  const flowId = (params.get("flow") ?? params.get("desktop_flow") ?? "").trim();

  const [flow, setFlow] = useState<{ device_name: string; platform: string; hwid: string; status: string } | null>(
    null,
  );
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isLoggedIn = Boolean(getAccessToken());

  useEffect(() => {
    if (!flowId) return;
    api
      .getDesktopFlow(flowId)
      .then((res) => setFlow(res.flow))
      .catch((err) => setError(err instanceof Error ? err.message : "Không tìm thấy phiên desktop"));
  }, [flowId]);

  async function onAuthorize(approve: boolean) {
    setError(null);
    try {
      await api.authorizeDesktopFlow(flowId, approve);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ủy quyền thất bại");
    }
  }

  return (
    <div className="mx-auto max-w-lg px-6 py-24">
      <div className="rounded-2xl border border-white/15 bg-[#101015] p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-amber-300/30 bg-amber-400/10 text-amber-300">
          <Laptop className="h-6 w-6" />
        </div>
        <h1 className="mt-4 font-display-cinema text-2xl font-bold text-white">Ghép nối Erlang Shen Desktop</h1>

        {!flowId ? (
          <p className="mt-3 text-xs text-zinc-400">
            Hãy bấm nút đăng nhập từ ứng dụng Erlang Shen Desktop để khởi tạo phiên kết nối (`?flow=...`).
          </p>
        ) : done ? (
          <div className="mt-6 space-y-2 text-emerald-300">
            <CheckCircle2 className="mx-auto h-8 w-8" />
            <p className="text-sm font-medium">Đã xác nhận! Ngài có thể quay lại ứng dụng Erlang Shen Desktop.</p>
          </div>
        ) : !isLoggedIn ? (
          <div className="mt-6">
            <p className="text-xs text-zinc-400">Ngài cần đăng nhập tài khoản Web Portal trước khi ủy quyền thiết bị.</p>
            <Link
              href={`/login?next=${encodeURIComponent(`/desktop-auth?flow=${flowId}`)}`}
              className="mt-4 inline-block rounded-lg bg-amber-300 px-6 py-2.5 text-xs font-semibold text-black"
            >
              Đăng nhập để tiếp tục
            </Link>
          </div>
        ) : flow ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-xl border border-white/10 bg-black/40 p-4 text-left font-mono-tech text-xs text-zinc-300">
              <div>Device: {flow.device_name}</div>
              <div>Platform: {flow.platform}</div>
              <div className="truncate">HWID: {flow.hwid}</div>
              <div>Status: {flow.status}</div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => onAuthorize(false)}
                className="flex-1 rounded-lg border border-white/15 py-2.5 text-xs font-semibold text-zinc-300 hover:bg-white/5"
              >
                Từ chối
              </button>
              <button
                type="button"
                onClick={() => onAuthorize(true)}
                className="flex-1 rounded-lg bg-amber-300 py-2.5 text-xs font-semibold text-black hover:bg-amber-200"
              >
                Cho phép đăng nhập
              </button>
            </div>
          </div>
        ) : null}

        {error && <p className="mt-4 text-xs text-red-400">{error}</p>}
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
