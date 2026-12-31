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
    <div className="mx-auto flex min-h-[82vh] max-w-md items-center px-6 pb-20 pt-28">
      <div className="w-full border border-white/25 bg-[#050505] p-8">
        <p className="font-mono-tech text-[10px] uppercase tracking-[0.26em] text-[#10b981]">
          RECOVERY // STEP {step}/3
        </p>
        <h1 className="mt-2 font-eurostile-extended text-2xl font-bold uppercase text-white">Khôi phục mật khẩu</h1>

        {step === 1 && (
          <form onSubmit={onInit} className="mt-6 space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email tài khoản"
              className="w-full border border-white/20 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-white"
            />
            {error && <p className="border border-red-400/35 bg-red-500/10 p-2.5 text-xs text-red-200">{error}</p>}
            <button
              type="submit"
              className="w-full border border-white bg-white py-3 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-black hover:bg-neutral-200"
            >
              Gửi mã PIN 6 số
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={onVerify} className="mt-6 space-y-4">
            {devPin && (
              <div className="border border-[#10b981]/40 bg-[#10b981]/10 p-3 font-mono-tech text-xs text-[#10b981]">
                Dev PIN: <strong>{devPin}</strong>
              </div>
            )}
            <input
              required
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="000000"
              className="w-full border border-white/20 bg-black px-3 py-3 text-center font-mono-tech text-xl tracking-[0.45em] text-white outline-none focus:border-white"
            />
            {error && <p className="border border-red-400/35 bg-red-500/10 p-2.5 text-xs text-red-200">{error}</p>}
            <button
              type="submit"
              className="w-full border border-white bg-white py-3 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-black hover:bg-neutral-200"
            >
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
              className="w-full border border-white/20 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-white"
            />
            {error && <p className="border border-red-400/35 bg-red-500/10 p-2.5 text-xs text-red-200">{error}</p>}
            <button
              type="submit"
              className="w-full border border-white bg-white py-3 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-black hover:bg-neutral-200"
            >
              Đặt lại mật khẩu
            </button>
          </form>
        )}

        <p className="mt-6 border-t border-white/15 pt-4 text-center text-xs text-white/55">
          <Link href="/login" className="text-white underline underline-offset-4">
            ← Quay lại đăng nhập
          </Link>
        </p>
      </div>
    </div>
  );
}
