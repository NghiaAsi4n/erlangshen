"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, saveAuthSession } from "@/lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [devPin, setDevPin] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onInit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.registerInit(email, password);
      if (res.dev_pin) setDevPin(res.dev_pin);
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng ký thất bại");
    }
  }

  async function onVerify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.registerVerify(email, pin);
      saveAuthSession(res, res.user);
      router.push("/portal");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Mã PIN không hợp lệ");
    }
  }

  return (
    <div className="mx-auto max-w-md px-6 py-24">
      <div className="rounded-2xl border border-white/10 bg-[#101015] p-8">
        <h1 className="font-display-cinema text-2xl font-bold text-white">Tạo tài khoản Erlang Shen</h1>
        <p className="mt-1 text-xs text-zinc-400">Bước {step}/2 — Xác thực qua mã PIN 6 chữ số</p>

        {step === 1 ? (
          <form onSubmit={onInit} className="mt-6 space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white"
            />
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mật khẩu (tối thiểu 8 ký tự)"
              className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white"
            />
            {error && <p className="text-xs text-red-400">{error}</p>}
            <button type="submit" className="w-full rounded-lg bg-amber-300 py-2.5 text-xs font-semibold text-black">
              Gửi mã PIN xác thực
            </button>
          </form>
        ) : (
          <form onSubmit={onVerify} className="mt-6 space-y-4">
            {devPin && (
              <div className="rounded-lg border border-amber-300/30 bg-amber-400/10 p-3 font-mono-tech text-xs text-amber-200">
                Dev PIN: <strong>{devPin}</strong>
              </div>
            )}
            <input
              required
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Nhập mã PIN 6 chữ số"
              className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-center font-mono-tech text-lg tracking-[0.4em] text-white"
            />
            {error && <p className="text-xs text-red-400">{error}</p>}
            <button type="submit" className="w-full rounded-lg bg-amber-300 py-2.5 text-xs font-semibold text-black">
              Xác nhận &amp; Hoàn tất
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
