"use client";

import { useEffect, useState } from "react";
import type { PublicSystemInfo } from "@erlangshen/contracts";
import { Settings } from "lucide-react";
import { api } from "@/lib/api";

const SWITCHES = [
  { key: "maintenance_mode", label: "Chế độ bảo trì", hint: "Chỉ admin dùng được API" },
  { key: "registrations_enabled", label: "Cho phép tài khoản mới", hint: "Tắt: chỉ tài khoản đã có đăng nhập được" },
  { key: "desktop_login_enabled", label: "Cho phép ghép nối desktop", hint: "Tắt: app desktop không đăng nhập mới được" },
  { key: "feedback_enabled", label: "Nhận phản hồi", hint: "Tắt: không gửi được phản hồi mới" },
] as const;
const FIELD = "w-full border border-white/20 bg-black px-3 py-2 text-xs text-white outline-none focus:border-white";

export function AdminSystemSettings() {
  const [system, setSystem] = useState<PublicSystemInfo | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    api.getSystem().then(setSystem).catch((err: Error) => setStatus(err.message));
  }, []);

  async function save(patch: Partial<PublicSystemInfo>) {
    setStatus(null);
    try {
      const { system: saved } = await api.adminUpdateSystem(patch);
      setSystem((prev) => prev && { ...prev, ...saved });
      setStatus("Đã lưu.");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Không thể lưu");
    }
  }

  const edit = (patch: Partial<PublicSystemInfo>) => setSystem((prev) => prev && { ...prev, ...patch });

  return (
    <section className="mt-8 border border-white/20 bg-[#050505] p-6">
      <h2 className="flex items-center gap-2 font-eurostile text-sm font-semibold uppercase text-white">
        <Settings className="h-4 w-4 text-[#10b981]" />
        Cấu hình hệ thống
      </h2>
      {system && (
        <div className="mt-4 grid gap-6 text-xs lg:grid-cols-2">
          <div className="divide-y divide-white/10">
            {SWITCHES.map((s) => (
              <label key={s.key} className="flex cursor-pointer items-center justify-between gap-4 py-3">
                <span>
                  <span className="block font-medium text-white">{s.label}</span>
                  <span className="text-white/50">{s.hint}</span>
                </span>
                <input
                  type="checkbox"
                  checked={system[s.key]}
                  onChange={(e) => save({ [s.key]: e.target.checked })}
                  className="h-4 w-4 accent-[#10b981]"
                />
              </label>
            ))}
          </div>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              save({ announcement: system.announcement, min_desktop_version: system.min_desktop_version });
            }}
          >
            <label className="flex cursor-pointer items-center gap-2 font-medium text-white">
              <input
                type="checkbox"
                checked={system.announcement.enabled}
                onChange={(e) => edit({ announcement: { ...system.announcement, enabled: e.target.checked } })}
                className="h-4 w-4 accent-[#10b981]"
              />
              Hiện thông báo trên web
            </label>
            {(["text_vi", "text_en"] as const).map((key) => (
              <input
                key={key}
                value={system.announcement[key]}
                maxLength={300}
                placeholder={key === "text_vi" ? "Nội dung tiếng Việt" : "Nội dung tiếng Anh"}
                aria-label={key === "text_vi" ? "Nội dung tiếng Việt" : "Nội dung tiếng Anh"}
                onChange={(e) => edit({ announcement: { ...system.announcement, [key]: e.target.value } })}
                className={FIELD}
              />
            ))}
            <label className="block text-white/50">
              Phiên bản desktop tối thiểu
              <input
                value={system.min_desktop_version}
                pattern="\d+\.\d+\.\d+"
                required
                onChange={(e) => edit({ min_desktop_version: e.target.value })}
                className={`${FIELD} mt-1`}
              />
            </label>
            <button type="submit" className="border border-[#10b981] bg-[#10b981]/15 px-4 py-2 font-mono-tech text-[11px] text-[#10b981]">
              Lưu
            </button>
          </form>
        </div>
      )}
      {status && <p role="status" className="mt-3 text-xs text-white/60">{status}</p>}
    </section>
  );
}
