"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, saveAuthSession } from "@/lib/api";
import { useLang } from "@/lib/i18n";

/** The public demo account only exists on a local development backend. */
const IS_DEV = process.env.NODE_ENV === "development";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { t } = useLang();
  const nextPath = params.get("next") || "/portal";

  const [email, setEmail] = useState(IS_DEV ? "demo@erlangshen.app" : "");
  const [password, setPassword] = useState(IS_DEV ? "Demo@123456" : "");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.login(email, password);
      saveAuthSession(res, res.user);
      if (!res.user.is_setup_completed) {
        router.push("/setup");
      } else {
        router.push(nextPath.startsWith("/") ? nextPath : "/portal");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng nhập thất bại");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[82vh] max-w-md items-center px-6 pb-20 pt-28">
      <div className="w-full border border-white/25 bg-[#050505] p-8">
        <p className="font-mono-tech text-[10px] uppercase tracking-[0.26em] text-[#10b981]">
          ERLANG SHEN // PORTAL
        </p>
        <h1 className="mt-2 font-eurostile-extended text-2xl font-bold uppercase text-white">
          {t("Đăng nhập", "Sign In")}
        </h1>
        {IS_DEV && (
          <p className="mt-2 font-mono-tech text-[11px] text-white/50">
            Demo: <span className="text-white/80">demo@erlangshen.app / Demo@123456</span>
          </p>
        )}

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block font-mono-tech text-[10px] uppercase tracking-wider text-white/55">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border border-white/20 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-white"
            />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="font-mono-tech text-[10px] uppercase tracking-wider text-white/55">
                {t("Mật khẩu", "Password")}
              </label>
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="font-mono-tech text-[10px] uppercase text-white/45 hover:text-white"
              >
                {showPw ? t("Ẩn", "Hide") : t("Hiện", "Show")}
              </button>
            </div>
            <input
              type={showPw ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border border-white/20 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-white"
            />
          </div>
          {error && <p className="border border-red-400/35 bg-red-500/10 p-2.5 text-xs text-red-200">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full border border-white bg-white py-3 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-black hover:bg-neutral-200 disabled:opacity-40"
          >
            {loading ? t("Đang xác thực...", "Signing in...") : t("Đăng nhập", "Sign In")}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-white/15 pt-4 text-xs text-white/55">
          <Link href="/forgot-password" className="hover:text-white">
            {t("Quên mật khẩu?", "Forgot password?")}
          </Link>
          <Link href="/register" className="text-white underline underline-offset-4">
            {t("Tạo tài khoản →", "Create account →")}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
