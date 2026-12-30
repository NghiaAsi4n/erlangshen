"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, saveAuthSession } from "@/lib/api";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = params.get("next") || "/portal";

  const [email, setEmail] = useState("demo@erlangshen.app");
  const [password, setPassword] = useState("Demo@123456");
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
    <div className="mx-auto max-w-md px-6 py-24">
      <div className="rounded-2xl border border-white/10 bg-[#101015] p-8">
        <h1 className="font-display-cinema text-2xl font-bold text-white">Đăng nhập</h1>
        <p className="mt-1 text-xs text-zinc-400">
          Demo: <span className="font-mono-tech text-amber-200">demo@erlangshen.app / Demo@123456</span>
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white outline-none focus:border-amber-300"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Mật khẩu</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white outline-none focus:border-amber-300"
            />
          </div>
          {error && <p className="text-xs text-red-400">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-amber-300 py-2.5 text-xs font-semibold uppercase tracking-wider text-black hover:bg-amber-200"
          >
            {loading ? "Đang xác thực..." : "Đăng nhập"}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-between text-xs text-zinc-400">
          <Link href="/forgot-password" className="hover:text-white">
            Quên mật khẩu?
          </Link>
          <Link href="/register" className="text-amber-300 hover:underline">
            Đăng ký tài khoản →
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
