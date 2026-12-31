"use client";

import Link from "next/link";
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
      router.push("/setup");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Mã PIN không hợp lệ");
    }
  }

  return (
    <div className="mx-auto flex min-h-[82vh] max-w-md items-center px-6 pb-20 pt-28">
      <div className="w-full border border-white/25 bg-[#050505] p-8">
        <p className="font-mono-tech text-[10px] uppercase tracking-[0.26em] text-[#10b981]">
          REGISTRATION // STEP {step}/2
        </p>
        <h1 className="mt-2 font-eurostile-extended text-2xl font-bold uppercase text-white">Tạo tài khoản</h1>
        <p className="mt-2 text-xs text-white/55">Xác thực email bằng mã PIN 6 chữ số (hiệu lực 10 phút).</p>

        {step === 1 ? (
          <form onSubmit={onInit} className="mt-6 space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Địa chỉ email"
              className="w-full border border-white/20 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-white"
            />
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mật khẩu (tối thiểu 8 ký tự)"
              className="w-full border border-white/20 bg-black px-3 py-2.5 text-sm text-white outline-none focus:border-white"
            />
            {error && <p className="border border-red-400/35 bg-red-500/10 p-2.5 text-xs text-red-200">{error}</p>}
            <button
              type="submit"
              className="w-full border border-white bg-white py-3 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-black hover:bg-neutral-200"
            >
              Gửi mã PIN xác thực
            </button>
          </form>
        ) : (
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
              Xác nhận &amp; Hoàn tất
            </button>
          </form>
        )}

        <div className="mt-6 border-t border-white/15 pt-4 text-center text-xs text-white/55">
          Đã có tài khoản?{" "}
          <Link href="/login" className="text-white underline underline-offset-4">
            Đăng nhập
          </Link>
        </div>
      </div>
    </div>
  );
}
