"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AUTH_CHANGE_EVENT, type UserProfile } from "@erlangshen/contracts";
import { getStoredUser } from "@/lib/api";

export function Navbar() {
  const [user, setUser] = useState<UserProfile | null>(null);

  useEffect(() => {
    const sync = () => setUser(getStoredUser());
    sync();
    window.addEventListener(AUTH_CHANGE_EVENT, sync);
    return () => window.removeEventListener(AUTH_CHANGE_EVENT, sync);
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-50 flex h-16 items-center justify-between gap-6 px-6 md:px-12 text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-24"
        style={{
          background:
            "linear-gradient(rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.55) 55%, rgba(0,0,0,0) 100%)",
        }}
      />

      <Link href="/" className="group flex items-center gap-3 select-none">
        <svg
          viewBox="0 0 250 200"
          className="h-5 w-auto fill-current text-white transition-transform duration-300 group-hover:scale-105"
          aria-label="ERLANG SHEN logo"
        >
          <polygon points="105,0 212,0 92,112 0,112" />
          <polygon points="158,88 250,88 145,200 38,200" />
        </svg>
        <span className="font-eurostile-extended text-sm font-bold tracking-[0.26em] text-white transition-colors group-hover:text-white/80">
          ERLANG SHEN
        </span>
      </Link>

      <nav className="ml-auto flex items-center gap-4 lg:gap-9">
        <Link
          href="/download"
          className="hidden lg:inline-flex font-eurostile text-xs font-medium uppercase tracking-[0.2em] text-white/75 transition-colors hover:text-white"
        >
          Tải xuống
        </Link>
        <Link
          href="/pricing"
          className="hidden lg:inline-flex font-eurostile text-xs font-medium uppercase tracking-[0.2em] text-white/75 transition-colors hover:text-white"
        >
          Bảng giá
        </Link>
        <Link
          href="/support"
          className="hidden lg:inline-flex font-eurostile text-xs font-medium uppercase tracking-[0.2em] text-white/75 transition-colors hover:text-white"
        >
          Hỗ trợ
        </Link>
        <Link
          href="/updates"
          className="hidden lg:inline-flex font-eurostile text-xs font-medium uppercase tracking-[0.2em] text-white/75 transition-colors hover:text-white"
        >
          Cập nhật
        </Link>
        {user?.role === "admin" && (
          <Link
            href="/admin"
            className="hidden lg:inline-flex font-eurostile text-xs font-medium uppercase tracking-[0.2em] text-white/90 underline underline-offset-4"
          >
            Admin
          </Link>
        )}
        <span aria-hidden="true" className="hidden h-5 w-px bg-white/25 lg:block" />
        <Link
          href={user ? "/portal" : "/login"}
          className="font-eurostile text-xs font-bold uppercase tracking-[0.2em] px-5 h-9 border border-white rounded-none flex items-center justify-center bg-white text-black transition-colors duration-200 hover:bg-neutral-200"
        >
          {user ? "PORTAL" : "BẮT ĐẦU"}
        </Link>
      </nav>
    </header>
  );
}
