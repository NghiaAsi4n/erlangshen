"use client";

import type { LangCode } from "@erlangshen/contracts";
import { useLang } from "@/lib/i18n";

interface LangToggleProps {
  light?: boolean;
  className?: string;
}

export function LangToggle({ light = false, className = "" }: LangToggleProps) {
  const { lang, setLang } = useLang();

  const borderClass = light ? "border-black/25" : "border-white/25";
  const activeClass = light ? "bg-black text-white" : "bg-white text-black";
  const idleClass = light ? "text-black/60 hover:text-black" : "text-white/60 hover:text-white";

  const options: Array<{ code: LangCode; label: string; aria: string }> = [
    { code: "vi", label: "VI", aria: "Chuyển sang Tiếng Việt" },
    { code: "en", label: "EN", aria: "Switch to English" },
  ];

  return (
    <div
      role="group"
      aria-label="Language switcher"
      className={`inline-flex h-8 shrink-0 items-stretch border ${borderClass} ${className}`}
    >
      {options.map((opt, idx) => {
        const active = lang === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            aria-label={opt.aria}
            aria-pressed={active}
            onClick={() => setLang(opt.code)}
            className={`px-2.5 font-mono-tech text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
              idx === 1 ? `border-l ${borderClass}` : ""
            } ${active ? activeClass : idleClass}`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
