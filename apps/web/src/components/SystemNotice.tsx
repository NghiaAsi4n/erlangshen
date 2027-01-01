"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { PublicSystemInfo } from "@erlangshen/contracts";
import { api } from "@/lib/api";
import { useLang } from "@/lib/i18n";

/** Maintenance notice or the admin's announcement. Renders nothing otherwise. */
export function SystemNotice() {
  const { lang, t } = useLang();
  const [system, setSystem] = useState<PublicSystemInfo | null>(null);

  useEffect(() => {
    api.getSystem().then(setSystem).catch(() => {});
  }, []);

  const announcement = system?.announcement;
  const text = system?.maintenance_mode
    ? t("Hệ thống đang bảo trì. Vui lòng quay lại sau.", "We are under maintenance. Please come back later.")
    : announcement?.enabled
      ? lang === "vi"
        ? announcement.text_vi
        : announcement.text_en
      : "";
  if (!text) return null;
  return (
    <div role="status" className="fixed inset-x-0 bottom-0 z-40 border-t border-white/20 bg-black px-6 py-3 text-center text-xs text-white">
      {text}
      {!system?.maintenance_mode && announcement?.link_url && (
        <Link href={announcement.link_url} className="ml-3 underline underline-offset-4">
          {t("Xem thêm", "Learn more")}
        </Link>
      )}
    </div>
  );
}
