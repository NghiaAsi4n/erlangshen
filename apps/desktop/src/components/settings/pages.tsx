import { useEffect, useState } from "react";
import { APP_VERSION, type FeedbackItem, type LangCode } from "@erlangshen/contracts";
import { getLang, locale, t } from "../../i18n";
import { chime, MAX_INSTRUCTIONS, type Prefs } from "../../prefs";
import { isOlderVersion, modelLabel } from "../../studio";
import type { EngineCapabilities, ModelOption } from "../../types";
import { WEATHER_CITIES, type WeatherCity } from "../../weather";
import { zoomFactor } from "../../zoom";
import { MARK_IDS, markLabel, PixelMark, type Mark } from "../PixelMark";
import type { Api } from "./account";
import { CONTROL, Row, Section, Select, Toggle } from "./ui";

export interface PageProps {
  api: Api;
  apiBase: string;
  signedIn: boolean;
  prefs: Prefs;
  onChangePrefs: (patch: Partial<Prefs>) => void;
  engine: EngineCapabilities;
  models: ModelOption[];
  hwid: string;
  weatherCity: WeatherCity | null;
  mark: Mark;
  /** Null in a browser preview, where the browser does the zooming. */
  zoom: { level: number; set: (level: number) => void } | null;
  onChangeLang: (lang: LangCode) => void;
  onChangeWeatherCity: (city: WeatherCity | null) => void;
  onChangeMark: (mark: Mark) => void;
  onRefreshEngine: () => void;
  onOpenWeb: (path: string) => void;
  onExportData: () => void;
}

const ZOOM_LEVELS = [-2, -1, 0, 1, 2, 3, 4, 6, 8];

export function AppearancePage({ prefs, onChangePrefs, mark, onChangeMark, weatherCity, onChangeWeatherCity, onChangeLang, zoom }: PageProps) {
  const levels = zoom && !ZOOM_LEVELS.includes(zoom.level) ? [...ZOOM_LEVELS, zoom.level].sort((a, b) => a - b) : ZOOM_LEVELS;
  return (
    <>
      <Section title={t("Chung", "General")}>
        <Select
          label={t("Giao diện", "Theme")}
          value={prefs.theme}
          options={[["system", t("Theo hệ thống", "System")], ["light", t("Sáng", "Light")], ["dark", t("Tối", "Dark")]]}
          onChange={(theme) => onChangePrefs({ theme })}
        />
        <Select label={t("Ngôn ngữ", "Language")} value={getLang()} options={[["vi", "Tiếng Việt"], ["en", "English"]]} onChange={onChangeLang} />
        <Select
          label={t("Phông chữ", "Font")}
          value={prefs.font}
          options={[["sans", "Inter"], ["serif", "Source Serif"], ["system", t("Theo hệ thống", "System")]]}
          onChange={(font) => onChangePrefs({ font })}
        />
        <Select
          label={t("Độ rộng hội thoại", "Transcript width")}
          value={prefs.width}
          options={[["narrow", t("Hẹp", "Narrow")], ["wide", t("Rộng", "Wide")]]}
          onChange={(width) => onChangePrefs({ width })}
        />
        {zoom && (
          <Select
            label={t("Thu phóng", "Zoom")}
            value={String(zoom.level)}
            options={levels.map((level) => [String(level), `${Math.round(zoomFactor(level) * 100)}%`])}
            onChange={(level) => zoom.set(Number(level))}
          />
        )}
      </Section>
      <Section title={t("Trợ năng", "Accessibility")}>
        <Select
          label={t("Chuyển động", "Motion")}
          value={prefs.motion}
          options={[["system", t("Theo hệ thống", "System")], ["reduce", t("Giảm bớt", "Reduced")]]}
          onChange={(motion) => onChangePrefs({ motion })}
        />
        <Toggle
          label={t("Cuộn xuống cuối khi gửi", "Scroll to the bottom on send")}
          hint={t("Tắt để giữ nguyên chỗ đang đọc.", "Turn this off to stay where you are reading.")}
          checked={prefs.scrollOnSend}
          onChange={(scrollOnSend) => onChangePrefs({ scrollOnSend })}
        />
      </Section>
      <Section title={t("Lời chào", "Greeting")}>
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
        <Select
          label={t("Thời tiết trong lời chào", "Weather in the greeting")}
          hint={t("Chỉ gửi tọa độ thành phố đã chọn tới Open-Meteo", "Only the chosen city's coordinates are sent to Open-Meteo")}
          value={weatherCity ?? ""}
          options={[["", t("Tắt", "Off")], ...(Object.keys(WEATHER_CITIES) as WeatherCity[]).map((city): [string, string] => [city, WEATHER_CITIES[city].label])]}
          onChange={(city) => onChangeWeatherCity((city || null) as WeatherCity | null)}
        />
      </Section>
    </>
  );
}

export function AssistantPage({ prefs, onChangePrefs }: PageProps) {
  return (
    <Section title={t("Chỉ dẫn riêng", "Instructions")}>
      <p className="pb-3 text-[12.5px] text-faint">
        {t(
          "Được gửi kèm mỗi lần viết kịch bản trên máy này, ví dụ giọng kể hay cách xưng hô bạn thích.",
          "Sent with every script written on this computer, for example the voice or wording you like.",
        )}
      </p>
      <textarea
        aria-label={t("Chỉ dẫn riêng", "Instructions")}
        rows={7}
        maxLength={MAX_INSTRUCTIONS}
        value={prefs.instructions}
        onChange={(e) => onChangePrefs({ instructions: e.target.value })}
        placeholder={t("ví dụ: câu ngắn, xưng 'tôi', không tiết lộ đoạn kết", "e.g. short sentences, do not give away the ending")}
        className="w-full resize-none rounded-xl border border-line bg-canvas p-3 text-[13.5px] leading-relaxed placeholder-faint"
      />
    </Section>
  );
}

export function CapabilitiesPage({ engine, models, onRefreshEngine }: PageProps) {
  const found = (ok: boolean) => (
    <span className={`shrink-0 text-[13px] ${ok ? "text-muted" : "text-danger"}`}>{ok ? t("Có", "Available") : t("Thiếu", "Missing")}</span>
  );
  return (
    <>
      <Section title="Local Engine">
        <Row label={t("Trạng thái", "Status")} hint={engine.online ? t("Đang chạy", "Running") : t("Chưa kết nối", "Not connected")}>
          <button type="button" onClick={onRefreshEngine} className={CONTROL}>{t("Kiểm tra lại", "Check again")}</button>
        </Row>
        {engine.online && (
          <>
            <Row label="FFmpeg" hint={t("Tách cảnh và xuất video", "Scene detection and export")}>{found(engine.ffmpegAvailable)}</Row>
            <Row label="FFprobe" hint={t("Đọc thông tin video", "Reads video information")}>{found(engine.ffprobeAvailable)}</Row>
            <Row label="faster-whisper" hint={t("Nghe lời thoại ngay trên máy", "Speech recognition on this computer")}>{found(engine.whisperAvailable)}</Row>
            <Row label="yt-dlp" hint={t("Tải video từ YouTube", "Downloads from YouTube")}>{found(engine.ytDlpAvailable)}</Row>
            <Row label={t("Bộ mã hoá", "Encoder")} hint={engine.hwEncoders.join(", ") || undefined}>
              <span className="shrink-0 text-[13px] text-muted">{engine.recommendedEncoder}</span>
            </Row>
          </>
        )}
      </Section>
      <Section title={t("Mô hình AI trên máy chủ", "AI models on the server")}>
        {models.length ? (
          models.map((m) => <Row key={m.id} label={modelLabel(m.id)} hint={m.provider} />)
        ) : (
          <p className="py-3 text-[13px] text-faint">{t("Máy chủ chưa trả về mô hình nào.", "The server has not listed any model.")}</p>
        )}
      </Section>
    </>
  );
}

export function NotificationsPage({ prefs, onChangePrefs }: PageProps) {
  return (
    <Section title={t("Trên máy này", "On this computer")}>
      <p className="pb-1 text-[12.5px] text-faint">
        {t("Khi một việc chạy xong mà bạn đang ở cửa sổ khác.", "When a task finishes while you are in another window.")}
      </p>
      <Toggle label={t("Nhấp nháy biểu tượng trên thanh tác vụ", "Flash the taskbar icon")} checked={prefs.flash} onChange={(flash) => onChangePrefs({ flash })} />
      <Toggle label={t("Phát âm thanh", "Play a sound")} checked={prefs.sound} onChange={(sound) => onChangePrefs({ sound })} />
      <Row label={t("Nghe thử âm thanh", "Try the sound")}>
        <button type="button" onClick={chime} className={CONTROL}>{t("Phát", "Play")}</button>
      </Row>
    </Section>
  );
}

export function PrivacyPage({ api, signedIn, onOpenWeb, onExportData }: PageProps) {
  const [sent, setSent] = useState<FeedbackItem[] | null>(null);
  useEffect(() => {
    if (signedIn) api<{ items: FeedbackItem[] }>("/feedback/mine").then((d) => setSent(d.items), () => setSent(null));
  }, [signedIn]);
  return (
    <>
      <Section title={t("Quyền riêng tư", "Privacy")}>
        <p className="pb-1 text-[12.5px] text-faint">
          {t(
            "Phim không bao giờ được tải lên. Chỉ văn bản (mốc cảnh, ghi chú, lời thoại) được gửi tới nhà cung cấp AI.",
            "Your film is never uploaded. Only text (scene times, notes, dialogue) is sent to the AI provider.",
          )}
        </p>
        <Row label={t("Chính sách quyền riêng tư", "Privacy policy")}>
          <button type="button" onClick={() => onOpenWeb("/privacy")} className={CONTROL}>{t("Mở", "Open")}</button>
        </Row>
        <Row label={t("Điều khoản", "Terms")}>
          <button type="button" onClick={() => onOpenWeb("/terms")} className={CONTROL}>{t("Mở", "Open")}</button>
        </Row>
      </Section>
      <Section title={t("Dữ liệu của bạn", "Your data")}>
        <Row label={t("Xuất dữ liệu", "Export data")} hint={t("Mọi dự án và phiên trên máy này, dạng JSON", "Every project and session on this computer, as JSON")}>
          <button type="button" onClick={onExportData} className={CONTROL}>{t("Xuất", "Export")}</button>
        </Row>
        {sent?.map((f) => (
          <Row key={f.id} label={f.subject} hint={`${new Date(f.created_at).toLocaleDateString(locale())} · ${f.status}`} />
        ))}
        {sent?.length === 0 && <Row label={t("Góp ý đã gửi", "Your feedback")} hint={t("Chưa có.", "None yet.")} />}
      </Section>
    </>
  );
}

export function WellbeingPage({ prefs, onChangePrefs }: PageProps) {
  const days = getLang() === "vi" ? ["CN", "T2", "T3", "T4", "T5", "T6", "T7"] : ["S", "M", "T", "W", "T", "F", "S"];
  return (
    <Section title={t("Thời gian và tập trung", "Time and focus")}>
      <Select
        label={t("Nhắc nghỉ giải lao", "Break reminders")}
        hint={t("Nhắc bạn nghỉ sau một khoảng làm việc.", "A nudge to take a break.")}
        value={String(prefs.breakMinutes)}
        options={[["0", t("Tắt", "Off")], ["30", t("30 phút", "30 minutes")], ["60", t("1 giờ", "1 hour")], ["120", t("2 giờ", "2 hours")]]}
        onChange={(minutes) => onChangePrefs({ breakMinutes: Number(minutes) })}
      />
      <Row label={t("Giờ yên tĩnh", "Quiet hours")} hint={t("App nhắc bạn nghỉ trong khung giờ này, không khoá gì cả.", "The app suggests stopping in these hours. Nothing is locked.")}>
        <div className="flex shrink-0 gap-1">
          {days.map((day, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={prefs.quietDays.includes(i)}
              onClick={() => onChangePrefs({ quietDays: prefs.quietDays.includes(i) ? prefs.quietDays.filter((d) => d !== i) : [...prefs.quietDays, i] })}
              className={`h-8 w-8 rounded-full text-[11.5px] ${prefs.quietDays.includes(i) ? "bg-ink text-canvas" : "bg-hover text-muted"}`}
            >
              {day}
            </button>
          ))}
        </div>
      </Row>
      {prefs.quietDays.length > 0 && (
        <Row label={t("Từ / đến", "From / to")}>
          <div className="flex shrink-0 gap-2">
            <input type="time" aria-label={t("Từ", "From")} value={prefs.quietFrom} onChange={(e) => e.target.value && onChangePrefs({ quietFrom: e.target.value })} className={CONTROL} />
            <input type="time" aria-label={t("Đến", "To")} value={prefs.quietTo} onChange={(e) => e.target.value && onChangePrefs({ quietTo: e.target.value })} className={CONTROL} />
          </div>
        </Row>
      )}
    </Section>
  );
}

export function DesktopPage({ apiBase, hwid, onOpenWeb }: PageProps) {
  const [update, setUpdate] = useState<{ step: "idle" | "checking" | "latest" | "offline" } | { step: "available"; version: string }>({ step: "idle" });
  const [folderError, setFolderError] = useState<string>();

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

  async function openFolder() {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("open_data_folder");
      setFolderError(undefined);
    } catch {
      setFolderError(t("Không mở được thư mục.", "Could not open the folder."));
    }
  }

  const updateHint = {
    idle: `${t("Đang dùng", "Installed")}: ${APP_VERSION}`,
    checking: t("Đang kiểm tra...", "Checking..."),
    latest: `${APP_VERSION} · ${t("bản mới nhất", "up to date")}`,
    offline: t("Không tải được thông tin cập nhật", "Could not load update information"),
    available: `${APP_VERSION} → ${update.step === "available" ? update.version : ""}`,
  }[update.step];

  const shortcuts: Array<[string, string]> = [
    ["Ctrl + N", t("Phiên mới", "New session")],
    ["Ctrl + K", t("Tìm kiếm", "Search")],
    ["Ctrl + ,", t("Cài đặt", "Settings")],
    ["Ctrl + + / − / 0", t("Thu phóng", "Zoom")],
  ];

  return (
    <>
      <Section title={t("Ứng dụng máy tính", "Desktop app")}>
        <Row label={t("Phiên bản", "Version")} hint={updateHint}>
          {update.step === "available" ? (
            <button type="button" onClick={() => onOpenWeb("/download")} className={CONTROL}>{t("Tải bản mới", "Download")}</button>
          ) : (
            <button type="button" disabled={update.step === "checking"} onClick={checkUpdates} className={CONTROL}>{t("Kiểm tra cập nhật", "Check for updates")}</button>
          )}
        </Row>
        <Row label={t("Thư mục dữ liệu", "Data folder")} hint={folderError ?? t("Nơi lưu các dự án trên máy này", "Where projects are kept on this computer")}>
          <button type="button" onClick={openFolder} className={CONTROL}>{t("Mở", "Open")}</button>
        </Row>
        <Row label={t("Mã máy", "Machine ID")} hint={hwid} />
      </Section>
      <Section title={t("Phím tắt", "Keyboard shortcuts")}>
        {shortcuts.map(([keys, action]) => (
          <Row key={keys} label={action}>
            <kbd className="shrink-0 rounded-md border border-line px-2 py-0.5 text-[12px] text-muted">{keys}</kbd>
          </Row>
        ))}
      </Section>
    </>
  );
}
