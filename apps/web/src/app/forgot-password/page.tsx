"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [devPin, setDevPin] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function onInit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.forgotPasswordInit(email);
      if (res.dev_pin) setDevPin(res.dev_pin);
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể gửi mã PIN");
    }
  }

  async function onVerify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api.forgotPasswordVerifyPin(email, pin);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Mã PIN không hợp lệ");
    }
  }

  async function onReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api.forgotPasswordReset(email, pin, newPassword);
      router.push("/login");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể đặt lại mật khẩu");
    }
  }

  return (
    <div className="mx-auto max-w-md px-6 py-24">
      <div className="rounded-2xl border border-white/10 bg-[#101015] p-8">
        <h1 className="font-display-cinema text-2xl font-bold text-white">Khôi phục mật khẩu</h1>
        <p className="mt-1 text-xs text-zinc-400">Bước {step}/3</p>

        {step === 1 && (
          <form onSubmit={onInit} className="mt-6 space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email tài khoản"
              className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white"
            />
            {error && <p className="text-xs text-red-400">{error}</p>}
            <button type="submit" className="w-full rounded-lg bg-amber-300 py-2.5 text-xs font-semibold text-black">
              Gửi mã PIN khôi phục
            </button>
          </form>
        )}

        {step === 2 && (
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
              Xác thực PIN
            </button>
          </form>
        )}

        {step === 3 && (
          <form onSubmit={onReset} className="mt-6 space-y-4">
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Mật khẩu mới (tối thiểu 8 ký tự)"
              className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white"
            />
            {error && <p className="text-xs text-red-400">{error}</p>}
            <button type="submit" className="w-full rounded-lg bg-amber-300 py-2.5 text-xs font-semibold text-black">
              Đặt lại mật khẩu
            </button>
          </form>
        )}

        <p className="mt-5 text-center text-xs text-zinc-400">
          <Link href="/login" className="text-amber-300 hover:underline">
            ← Quay lại đăng nhập
          </Link>
        </p>
      </div>
    </div>
  );
}
