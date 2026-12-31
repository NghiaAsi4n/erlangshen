"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { AUTH_CHANGE_EVENT, type UserProfile } from "@erlangshen/contracts";
import { ErlangLogoMark } from "@/components/ErlangLogoMark";
import { LangToggle } from "@/components/LangToggle";
import { getStoredUser } from "@/lib/api";
import { useLang } from "@/lib/i18n";

const LIGHT_ROUTES = new Set(["/brand", "/about"]);

export function Navbar() {
  const pathname = usePathname();
  const { t } = useLang();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isLight = LIGHT_ROUTES.has(pathname) && !scrolled;

  const navLinks = [
    { href: "/download", label: t("Tải xuống", "Download") },
    { href: "/pricing", label: t("Bảng giá", "Pricing") },
    { href: "/analyse", label: t("Phân tích", "Analyse") },
    { href: "/project", label: t("Dự án", "Projects") },
    { href: "/support", label: t("Hỗ trợ", "Support") },
    { href: "/contact", label: t("Liên hệ", "Contact") },
  ];

  useEffect(() => {
    const sync = () => setUser(getStoredUser());
    sync();
    window.addEventListener(AUTH_CHANGE_EVENT, sync);
    return () => window.removeEventListener(AUTH_CHANGE_EVENT, sync);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const inkClass = isLight ? "text-black" : "text-white";
  const mutedInkClass = isLight ? "text-black/65 hover:text-black" : "text-white/75 hover:text-white";
  const dividerClass = isLight ? "bg-black/20" : "bg-white/25";
  const bgStyle = scrolled
    ? "bg-black/92 backdrop-blur-md border-b border-white/15"
    : isLight
      ? "bg-[#f2f2ee]/92 backdrop-blur-sm border-b border-black/15"
      : "bg-gradient-to-b from-black/92 via-black/55 to-transparent";

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 flex h-16 items-center justify-between gap-4 px-6 transition-colors duration-200 md:px-10 ${inkClass} ${bgStyle}`}
      >
        <Link href="/" className="group flex shrink-0 items-center gap-3 select-none">
          <ErlangLogoMark
            className={`h-6 w-auto transition-transform duration-300 group-hover:scale-105 ${isLight ? "text-black" : "text-[#EAE6DC]"}`}
            aria-label="ERLANG SHEN logo"
          />
          <span className="font-eurostile-extended text-sm font-bold tracking-[0.24em] whitespace-nowrap transition-opacity group-hover:opacity-80">
            ERLANG SHEN
          </span>
        </Link>

        <nav className="ml-auto flex items-center gap-3 lg:gap-5 xl:gap-6">
          {navLinks.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`hidden whitespace-nowrap font-eurostile text-xs font-medium uppercase tracking-[0.16em] transition-colors lg:inline-flex ${
                  active ? `${inkClass} underline underline-offset-4` : mutedInkClass
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          {user?.role === "admin" && (
            <Link
              href="/admin"
              className={`hidden whitespace-nowrap font-eurostile text-xs font-medium uppercase tracking-[0.16em] underline underline-offset-4 lg:inline-flex ${inkClass}`}
            >
              Admin
            </Link>
          )}
          <span aria-hidden="true" className={`hidden h-5 w-px lg:block ${dividerClass}`} />
          <LangToggle light={isLight} />
          <Link
            href={user ? "/portal" : "/login"}
            className={`hidden h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-none border px-4 font-eurostile text-xs font-bold uppercase tracking-[0.18em] transition-colors duration-200 sm:flex ${
              isLight
                ? "border-black bg-black text-white hover:bg-neutral-800"
                : "border-white bg-white text-black hover:bg-neutral-200"
            }`}
          >
            {user ? t("CỔNG STUDIO", "PORTAL") : t("BẮT ĐẦU", "GET STARTED")}
          </Link>
          <button
            type="button"
            aria-label={t("Mở trình đơn điều hướng", "Toggle navigation menu")}
            onClick={() => setMobileOpen((v) => !v)}
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center border lg:hidden ${
              isLight ? "border-black/25 text-black" : "border-white/25 text-white"
            }`}
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </nav>
      </header>

      {mobileOpen && (
        <div className="fixed inset-x-0 top-16 z-40 border-b border-white/20 bg-black px-6 py-6 text-white lg:hidden">
          <div className="flex flex-col gap-3">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="border-b border-white/10 py-2 font-eurostile text-xs uppercase tracking-[0.2em] text-white/80 hover:text-white"
              >
                {item.label}
              </Link>
            ))}
            <div className="grid grid-cols-2 gap-2 pt-2 text-xs text-white/65">
              <Link href="/community" className="hover:text-white">{t("Cộng đồng", "Community")}</Link>
              <Link href="/developers" className="hover:text-white">{t("Nhà phát triển", "Developers")}</Link>
              <Link href="/roadmap" className="hover:text-white">{t("Lộ trình", "Roadmap")}</Link>
              <Link href="/updates" className="hover:text-white">{t("Cập nhật", "Changelog")}</Link>
              <Link href="/about" className="hover:text-white">{t("Giới thiệu", "About")}</Link>
              <Link href="/brand" className="hover:text-white">{t("Thương hiệu", "Brand")}</Link>
            </div>
            <Link
              href={user ? "/portal" : "/login"}
              className="mt-3 flex h-10 items-center justify-center border border-white bg-white font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-black"
            >
              {user ? t("CỔNG STUDIO", "PORTAL") : t("BẮT ĐẦU", "GET STARTED")}
            </Link>
          </div>
        </div>
      )}
    </>
  );
}
