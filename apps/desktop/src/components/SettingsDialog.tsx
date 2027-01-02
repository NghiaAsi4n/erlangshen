import { useState, type ReactNode } from "react";
import { APP_VERSION, type LangCode } from "@erlangshen/contracts";
import { getLang, locale, t } from "../i18n";
import { isOlderVersion, quotaUsage, type Quota } from "../studio";
import type { EngineCapabilities } from "../types";
import { WEATHER_CITIES, type WeatherCity } from "../weather";
import { Dialog } from "./Dialog";
import { MARK_IDS, markLabel, PixelMark, type Mark } from "./PixelMark";

const CONTROL = "shrink-0 rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-[13px] hover:bg-hover disabled:opacity-50";

function Row({ label, hint, children }: { label: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-t border-line py-3">
      <div className="min-w-0">
        <div className="text-[13.5px]">{label}</div>
        {hint && <div className="text-[12px] break-words text-faint">{hint}</div>}
      </div>
      {children}
    </div>
  );
}

interface SettingsDialogProps {
  engine: EngineCapabilities;
  quota: Quota | null;
  hwid: string;
  weatherCity: WeatherCity | null;
  mark: Mark;
  apiBase: string;
  onChangeLang: (lang: LangCode) => void;
  onChangeWeatherCity: (city: WeatherCity | null) => void;
  onChangeMark: (mark: Mark) => void;
  onRefreshEngine: () => void;
  onOpenWeb: (path: string) => void;
  onClose: () => void;
}

export function SettingsDialog({ engine, quota, hwid, weatherCity, mark, apiBase, onChangeLang, onChangeWeatherCity, onChangeMark, onRefreshEngine, onOpenWeb, onClose }: SettingsDialogProps) {
  const [update, setUpdate] = useState<{ step: "idle" | "checking" | "latest" | "offline" } | { step: "available"; version: string }>({ step: "idle" });
  const usage = quota && quotaUsage(quota, new Date());

  async function checkUpdates() {
    setUpdate({ step: "checking" });
    try {
      const res = await fetch(`${apiBase}/public/releases`, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { items = [] } = (await res.json()) as { items?: Array<{ version: string; is_latest?: boolean }> };
      const version = (items.find((r) => r.is_latest) ?? items[0])?.version.replace(/^v/, "");
      setUpdate(version && isOlderVersion(APP_VERSION, version) ? { step: "available", version } : { step: "latest" });
    } catch {
      setUpdate({ step: "offline" });
    }
  }

  const updateHint = {
    idle: `${t("Đang dùng", "Installed")}: ${APP_VERSION}`,
    checking: t("Đang kiểm tra...", "Checking..."),
    latest: `${APP_VERSION} · ${t("bản mới nhất", "up to date")}`,
    offline: t("Không tải được thông tin cập nhật", "Could not load update information"),
    available: `${APP_VERSION} → ${update.step === "available" ? update.version : ""}`,
  }[update.step];

  return (
    <Dialog title={t("Cài đặt", "Settings")} onClose={onClose}>
      <Row label={t("Ngôn ngữ", "Language")}>
        <select aria-label={t("Ngôn ngữ", "Language")} value={getLang()} onChange={(e) => onChangeLang(e.target.value as LangCode)} className={CONTROL}>
          <option value="vi">Tiếng Việt</option>
          <option value="en">English</option>
        </select>
      </Row>
      <Row
        label={t("Mức sử dụng AI", "AI usage")}
        hint={
          usage && quota
            ? t(
                `Còn ${quota.remaining.toLocaleString(locale())} / ${quota.limit.toLocaleString(locale())} credits · đặt lại ${usage.resets}`,
                `${quota.remaining.toLocaleString(locale())} of ${quota.limit.toLocaleString(locale())} credits left · resets ${usage.resets}`,
              )
            : t("Đăng nhập để xem", "Sign in to see it")
        }
      >
        {usage && (
          <div className="h-1.5 w-32 shrink-0 overflow-hidden rounded-full bg-active">
            <div className="h-full bg-link" style={{ width: `${usage.percent}%` }} />
          </div>
        )}
      </Row>
      <Row label={t("Hình trước lời chào", "Mark before the greeting")} hint={markLabel(mark)}>
        <div className="flex shrink-0 gap-1">
          {MARK_IDS.map((id) => (
            <button
              key={id}
              type="button"
              aria-label={markLabel(id)}
              aria-pressed={id === mark}
              onClick={() => onChangeMark(id)}
              className={`flex h-13 w-11 items-center justify-center rounded-lg border ${id === mark ? "border-link bg-hover" : "border-transparent hover:bg-hover"}`}
            >
              <PixelMark mark={id} />
            </button>
          ))}
        </div>
      </Row>
      <Row
        label={t("Thời tiết trong lời chào", "Weather in the greeting")}
        hint={t("Chỉ gửi tọa độ thành phố đã chọn tới Open-Meteo", "Only the chosen city's coordinates are sent to Open-Meteo")}
      >
        <select
          aria-label={t("Thời tiết trong lời chào", "Weather in the greeting")}
          value={weatherCity ?? ""}
          onChange={(e) => onChangeWeatherCity((e.target.value || null) as WeatherCity | null)}
          className={CONTROL}
        >
          <option value="">{t("Tắt", "Off")}</option>
          {(Object.keys(WEATHER_CITIES) as WeatherCity[]).map((city) => (
            <option key={city} value={city}>{WEATHER_CITIES[city].label}</option>
          ))}
        </select>
      </Row>
      <Row label="Local Engine" hint={engine.online ? t("Đang chạy", "Running") : t("Chưa kết nối", "Not connected")}>
        <button type="button" onClick={onRefreshEngine} className={CONTROL}>{t("Kiểm tra lại", "Check again")}</button>
      </Row>
      <Row label={t("Phiên bản", "Version")} hint={updateHint}>
        {update.step === "available" ? (
          <button type="button" onClick={() => onOpenWeb("/download")} className={CONTROL}>{t("Tải bản mới", "Download")}</button>
        ) : (
          <button type="button" disabled={update.step === "checking"} onClick={checkUpdates} className={CONTROL}>{t("Kiểm tra cập nhật", "Check for updates")}</button>
        )}
      </Row>
      <Row label={t("Mã máy", "Machine ID")} hint={hwid} />
    </Dialog>
  );
}
