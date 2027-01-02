import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Film,
  FolderOpen,
  Layers,
  Link2,
  Mic,
  Play,
  Plus,
  Redo2,
  Scissors,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import type {
  ArtifactTab,
  ExportSettings,
  PresetOption,
  SceneItem,
  VoiceOption,
} from "../types";
import type { PlanEntitlements } from "@erlangshen/contracts";
import type { DialogueLine } from "../types";
import { t } from "../i18n";
import { exportRefusal, localName, sceneDialogue, voiceLabel } from "../studio";

interface StudioArtifactPanelProps {
  projectName: string;
  videoPath: string;
  youtubeUrl: string;
  sceneThreshold: number;
  tab: ArtifactTab;
  scenes: SceneItem[];
  dialogue?: DialogueLine[];
  loadThumbnail: (videoPath: string, timestampMs: number) => Promise<string>;
  /** What is running now; only one step runs at a time. */
  busyStep: string | null;
  entitlements: PlanEntitlements;
  scriptText: string;
  tone: "cinematic" | "dramatic" | "documentary" | "fast-paced";
  language: "vi" | "en";
  targetDurationSec: number;
  presets: PresetOption[];
  selectedPresetId: string;
  voices: VoiceOption[];
  voiceId: string;
  voiceProvider: "vbee" | "edge-tts";
  voiceSpeed: number;
  voiceStatus: string | null;
  narrationMs: number | null;
  voiceAudioUrl: string | null;
  exportSettings: ExportSettings;
  exportProgress: number | null;
  exportStatus: string | null;
  ffmpegReady: boolean;
  recommendedEncoder: string;
  canUndo: boolean;
  canRedo: boolean;
  onChangeTab: (tab: ArtifactTab) => void;
  onClose: () => void;
  onChangeVideoPath: (val: string) => void;
  onPickVideoFile: () => void;
  onChangeYoutubeUrl: (val: string) => void;
  onIngestYoutube: () => void;
  onRecognizeDialogue: () => void;
  onImportSubtitles: () => void;
  onPickOutputPath: () => void;
  onChangeThreshold: (val: number) => void;
  onToggleScene: (index: number) => void;
  onUpdateSceneSummary: (index: number, summary: string) => void;
  onMoveScene: (index: number, dir: -1 | 1) => void;
  onAddScene: () => void;
  onRemoveScene: (index: number) => void;
  onDetectScenes: () => void;
  onChangeScript: (val: string) => void;
  onChangeTone: (val: "cinematic" | "dramatic" | "documentary" | "fast-paced") => void;
  onChangeLanguage: (val: "vi" | "en") => void;
  onChangeTargetDuration: (val: number) => void;
  onChangePreset: (id: string) => void;
  onGenerateScript: () => void;
  onChangeVoiceId: (id: string, provider: "vbee" | "edge-tts") => void;
  onChangeVoiceSpeed: (val: number) => void;
  onSynthesizeVoice: () => void;
  onChangeExportSettings: (patch: Partial<ExportSettings>) => void;
  onExportVideo: () => void;
  onUndo: () => void;
  onRedo: () => void;
}

/** Loads its frame only when it scrolls into view: a film can have thousands of scenes. */
function SceneThumbnail({ load }: { load: () => Promise<string> }) {
  const box = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      load().then(setSrc, () => {});
    });
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={box} className="aspect-video w-20 shrink-0 overflow-hidden rounded bg-rail">
      {src && <img src={src} alt="" className="h-full w-full object-cover" />}
    </div>
  );
}

export function StudioArtifactPanel({
  loadThumbnail,
  projectName,
  videoPath,
  youtubeUrl,
  sceneThreshold,
  tab,
  scenes,
  dialogue,
  busyStep,
  entitlements,
  scriptText,
  tone,
  language,
  targetDurationSec,
  presets,
  selectedPresetId,
  voices,
  voiceId,
  voiceProvider,
  voiceSpeed,
  voiceStatus,
  narrationMs,
  voiceAudioUrl,
  exportSettings,
  exportProgress,
  exportStatus,
  ffmpegReady,
  recommendedEncoder,
  canUndo,
  canRedo,
  onChangeTab,
  onClose,
  onChangeVideoPath,
  onPickVideoFile,
  onChangeYoutubeUrl,
  onIngestYoutube,
  onRecognizeDialogue,
  onImportSubtitles,
  onPickOutputPath,
  onChangeThreshold,
  onToggleScene,
  onUpdateSceneSummary,
  onMoveScene,
  onAddScene,
  onRemoveScene,
  onDetectScenes,
  onChangeScript,
  onChangeTone,
  onChangeLanguage,
  onChangeTargetDuration,
  onChangePreset,
  onGenerateScript,
  onChangeVoiceId,
  onChangeVoiceSpeed,
  onSynthesizeVoice,
  onChangeExportSettings,
  onExportVideo,
  onUndo,
  onRedo,
}: StudioArtifactPanelProps) {
  const TABS: Array<{ id: ArtifactTab; label: string; icon: typeof Layers }> = [
    { id: "scenes", label: t("Cảnh", "Scenes"), icon: Layers },
    { id: "script", label: t("Kịch bản", "Script"), icon: Sparkles },
    { id: "voice", label: t("Giọng đọc", "Voice"), icon: Mic },
    { id: "timeline", label: "Timeline", icon: Scissors },
  ];

  const busy = busyStep !== null;
  const selectedScenes = scenes.filter((s) => s.selected);
  const totalDurationSec = selectedScenes.reduce((acc, s) => acc + Math.max(0, (s.end_ms - s.start_ms) / 1000), 0);
  const wordCount = scriptText.trim() ? scriptText.trim().split(/\s+/).length : 0;
  const estReadSec = Math.round(wordCount / (2.6 * voiceSpeed));

  return (
    <aside className="flex h-full w-[420px] shrink-0 flex-col border-l border-line bg-canvas">
      {/* Artifact Header */}
      <div className="flex h-12 items-center justify-between border-b border-line px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Film className="h-4 w-4 shrink-0 text-muted" />
          <span className="truncate text-[13px] font-medium text-ink">{projectName}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            data-tip={t("Hoàn tác (Ctrl+Z)", "Undo (Ctrl+Z)")}
            className="rounded-md p-1 text-muted hover:bg-hover hover:text-ink disabled:opacity-30"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            data-tip={t("Làm lại (Ctrl+Shift+Z)", "Redo (Ctrl+Shift+Z)")}
            className="rounded-md p-1 text-muted hover:bg-hover hover:text-ink disabled:opacity-30"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            data-tip={t("Đóng Studio", "Close Studio")}
            className="rounded-md p-1 text-muted transition hover:bg-hover hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Segmented Tab Strip */}
      <div className="flex gap-1 border-b border-line bg-canvas p-2">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = item.id === tab;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTab(item.id)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-[12px] font-medium transition ${
                active
                  ? "bg-active text-ink"
                  : "text-muted hover:bg-hover hover:text-ink"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {busyStep && (
        <div role="status" className="border-b border-line bg-rail px-4 py-2 text-[12px] text-muted">
          {busyStep}
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {tab === "scenes" && (
          <div className="space-y-3">
            {/* Local File Input */}
            <div className="space-y-2 rounded-xl border border-line bg-canvas p-3">
              <div className="flex items-center gap-2">
                <input
                  value={videoPath}
                  onChange={(e) => onChangeVideoPath(e.target.value)}
                  placeholder={t("Đường dẫn file video cục bộ (.mp4/.mov/.mkv)", "Path to a local video file (.mp4/.mov/.mkv)")}
                  className="min-w-0 flex-1 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none"
                />
                <button
                  type="button"
                  onClick={onPickVideoFile}
                  data-tip={t("Chọn file video", "Choose a video file")}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-line bg-hover px-2.5 py-1.5 text-[11px] text-ink hover:bg-hover"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-muted" />
                  {t("Chọn file", "Browse")}
                </button>
              </div>

              {/* YouTube URL Ingest */}
              <div className="flex items-center gap-2">
                <Link2 className="h-3.5 w-3.5 shrink-0 text-muted" />
                <input
                  value={youtubeUrl}
                  onChange={(e) => onChangeYoutubeUrl(e.target.value)}
                  placeholder="https://youtube.com/watch?v=..."
                  className="min-w-0 flex-1 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={onIngestYoutube}
                  className="disabled:opacity-40 shrink-0 rounded-md border border-ink/25 bg-hover px-2.5 py-1.5 text-[11px] font-medium text-ink hover:bg-active"
                >
                  {t("Tải về", "Download")}
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <label className="flex flex-1 items-center gap-2 text-[11px] text-muted">
                  <span>{t("Ngưỡng", "Threshold")}: {sceneThreshold.toFixed(2)}</span>
                  <input
                    type="range"
                    min="0.05"
                    max="0.9"
                    step="0.05"
                    value={sceneThreshold}
                    onChange={(e) => onChangeThreshold(parseFloat(e.target.value))}
                    className="flex-1 accent-ink"
                  />
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onDetectScenes}
                  className="disabled:opacity-40 rounded-md bg-ink px-2.5 py-1 text-[11.5px] font-medium text-canvas hover:bg-ink/85"
                >
                  {t("Tách cảnh", "Detect scenes")}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas p-3 text-[11.5px] text-muted">
              <span>
                {t("Lời thoại", "Dialogue")}:{" "}
                {dialogue ? (dialogue.length ? t(`${dialogue.length} câu`, `${dialogue.length} lines`) : t("phim không có lời thoại", "the film has no dialogue")) : t("chưa có", "none yet")}
              </span>
              <span className="flex gap-1.5">
                <button
                  type="button"
                  disabled={busy || !videoPath}
                  onClick={onImportSubtitles}
                  className="rounded-md border border-line px-2.5 py-1 text-[11px] text-ink hover:bg-hover disabled:opacity-40"
                >
                  {t("Nhập phụ đề", "Import subtitles")}
                </button>
                <button
                  type="button"
                  disabled={busy || !videoPath}
                  onClick={onRecognizeDialogue}
                  data-tip={t("Nhận dạng ngay trên máy này. Lần đầu cần tải bộ nhận dạng khoảng 500 MB.", "Runs on this computer. The first time, it downloads a recogniser of about 500 MB.")}
                  className="rounded-md bg-ink px-2.5 py-1 text-[11px] font-medium text-canvas hover:bg-ink/85 disabled:opacity-40"
                >
                  {t("Nghe lời thoại", "Listen to dialogue")}
                </button>
              </span>
            </div>

            <div className="flex items-center justify-between text-[11.5px] text-muted">
              <span>
                {selectedScenes.length}/{scenes.length} {t("cảnh đã chọn", "scenes selected")} · {totalDurationSec.toFixed(1)}s
              </span>
              <button
                type="button"
                onClick={onAddScene}
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-ink hover:bg-hover"
              >
                <Plus className="h-3 w-3" /> {t("Thêm cảnh", "Add scene")}
              </button>
            </div>

            <div className="space-y-2">
              {scenes.map((sc, i) => (
                <div
                  key={`${sc.index}-${i}`}
                  className={`rounded-xl border p-3 transition ${
                    sc.selected
                      ? "border-ink/25 bg-canvas"
                      : "border-line bg-canvas opacity-65"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sc.selected}
                        onChange={() => onToggleScene(sc.index)}
                        className="accent-ink"
                      />
                      <span className="font-mono text-[11px] font-semibold text-ink">
                        {t("Cảnh", "Scene")} {String(sc.index).padStart(2, "0")}
                      </span>
                    </label>
                    <div className="flex items-center gap-1">
                      <span className="mr-1 font-mono text-[10.5px] text-muted">
                        {(sc.start_ms / 1000).toFixed(1)}s – {(sc.end_ms / 1000).toFixed(1)}s
                      </span>
                      <button
                        type="button"
                        disabled={i === 0}
                        onClick={() => onMoveScene(sc.index, -1)}
                        aria-label={t(`Đưa cảnh ${sc.index} lên`, `Move scene ${sc.index} up`)}
                        className="rounded p-0.5 text-muted hover:bg-hover disabled:opacity-30"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={i === scenes.length - 1}
                        onClick={() => onMoveScene(sc.index, 1)}
                        aria-label={t(`Đưa cảnh ${sc.index} xuống`, `Move scene ${sc.index} down`)}
                        className="rounded p-0.5 text-muted hover:bg-hover disabled:opacity-30"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveScene(sc.index)}
                        aria-label={t(`Xoá cảnh ${sc.index}`, `Delete scene ${sc.index}`)}
                        className="rounded p-0.5 text-muted hover:text-danger"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    {videoPath && (
                      <SceneThumbnail
                        key={`${videoPath}|${sc.start_ms}|${sc.end_ms}`}
                        load={() => loadThumbnail(videoPath, Math.round((sc.start_ms + sc.end_ms) / 2))}
                      />
                    )}
                    <input
                      value={sc.summary}
                      onChange={(e) => onUpdateSceneSummary(sc.index, e.target.value)}
                      aria-label={t(`Ghi chú cảnh ${sc.index}`, `Note for scene ${sc.index}`)}
                      className="min-w-0 flex-1 rounded border border-transparent bg-rail px-2 py-1 text-[12.5px] text-ink outline-none focus:border-ink/40"
                    />
                  </div>
                  {dialogue && sceneDialogue(sc, dialogue) && (
                    <p className="mt-1.5 line-clamp-3 px-2 text-[11.5px] leading-relaxed text-muted">“{sceneDialogue(sc, dialogue)}”</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "script" && (
          <div className="flex h-full flex-col gap-3">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={tone}
                onChange={(e) => onChangeTone(e.target.value as typeof tone)}
                className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none"
              >
                <option value="cinematic">{t("Phong cách: Điện ảnh", "Style: Cinematic")}</option>
                <option value="dramatic">{t("Phong cách: Kịch tính", "Style: Dramatic")}</option>
                <option value="documentary">{t("Phong cách: Tài liệu", "Style: Documentary")}</option>
                <option value="fast-paced">{t("Phong cách: Nhịp nhanh", "Style: Fast-paced")}</option>
              </select>
              <select
                value={language}
                onChange={(e) => onChangeLanguage(e.target.value as typeof language)}
                className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none"
              >
                <option value="vi">{t("Ngôn ngữ: Tiếng Việt", "Language: Vietnamese")}</option>
                <option value="en">{t("Ngôn ngữ: Tiếng Anh", "Language: English")}</option>
              </select>
            </div>

            {presets.length > 0 && (
              <select
                value={selectedPresetId}
                onChange={(e) => onChangePreset(e.target.value)}
                className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none"
              >
                <option value="">{t("Không dùng preset", "No preset")}</option>
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {localName(p.name)} ({p.default_tempo}x)
                  </option>
                ))}
              </select>
            )}

            <div className="flex items-center justify-between gap-3 text-[11.5px] text-muted">
              <label className="flex flex-1 items-center gap-2">
                <span>{t("Thời lượng", "Length")}: {targetDurationSec}s</span>
                <input
                  type="range"
                  min="30"
                  max="600"
                  step="15"
                  value={targetDurationSec}
                  onChange={(e) => onChangeTargetDuration(parseInt(e.target.value, 10))}
                  className="flex-1 accent-ink"
                />
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={onGenerateScript}
                className="disabled:opacity-40 rounded-md bg-ink px-3 py-1 text-[11.5px] font-medium text-canvas hover:bg-ink/85"
              >
                {t("Viết kịch bản", "Write script")}
              </button>
            </div>

            <textarea
              value={scriptText}
              onChange={(e) => onChangeScript(e.target.value)}
              rows={16}
              placeholder={t("Kịch bản AI sẽ xuất hiện tại đây...", "The AI script will appear here...")}
              className="flex-1 resize-none rounded-xl border border-line bg-canvas p-3.5 text-[13px] leading-relaxed text-ink outline-none focus:border-ink/40"
            />
            <div className="flex justify-between font-mono text-[10.5px] text-faint">
              <span>{wordCount} {t("từ", "words")} · {selectedScenes.length} {t("cảnh", "scenes")}</span>
              <span>{t("Thời gian đọc", "Reading time")}: ~{estReadSec}s @ {voiceSpeed.toFixed(2)}x</span>
            </div>
          </div>
        )}

        {tab === "voice" && (
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[12px] text-muted">{t("Giọng đọc", "Voice")}</label>
              <select
                value={voiceId}
                onChange={(e) => {
                  const opt = voices.find((v) => v.id === e.target.value);
                  onChangeVoiceId(e.target.value, opt?.provider ?? voiceProvider);
                }}
                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-[12.5px] text-ink outline-none focus:border-ink/40"
              >
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {voiceLabel(v.name)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 flex justify-between text-[12px] text-muted">
                <span>{t("Tốc độ đọc", "Reading speed")}</span>
                <span className="font-mono text-ink">{voiceSpeed.toFixed(2)}x</span>
              </label>
              <input
                type="range"
                min="0.6"
                max="1.6"
                step="0.05"
                value={voiceSpeed}
                onChange={(e) => onChangeVoiceSpeed(parseFloat(e.target.value))}
                className="w-full accent-ink"
              />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={onSynthesizeVoice}
              className="disabled:opacity-40 inline-flex items-center gap-2 rounded-lg bg-ink px-4 py-2 text-[12.5px] font-medium text-canvas hover:bg-ink/85"
            >
              <Play className="h-3.5 w-3.5" />
              {t("Tạo giọng đọc", "Create voiceover")} ({voiceProvider})
            </button>

            {voiceStatus && (
              <div className="rounded-xl border border-line bg-rail p-3 text-[12px] text-ink">
                {voiceStatus}
              </div>
            )}

            {voiceAudioUrl && (
              <div className="rounded-xl border border-line bg-canvas p-3">
                <div className="mb-2 text-[11px] text-muted">{t("Nghe thử", "Listen")}</div>
                <audio controls src={voiceAudioUrl} className="w-full h-9" />
              </div>
            )}
          </div>
        )}

        {tab === "timeline" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-canvas p-3">
              <div className="mb-2 flex items-center justify-between text-[11px] text-muted">
                <span>V1 · Video ({selectedScenes.length} clips · {totalDurationSec.toFixed(1)}s)</span>
                <span className="font-mono">{ffmpegReady ? recommendedEncoder : t("Chưa có FFmpeg", "FFmpeg missing")}</span>
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-2">
                {selectedScenes.map((s, idx) => (
                  <div
                    key={`${s.index}-${idx}`}
                    className="min-w-[112px] rounded-lg border border-ink/25 bg-hover px-2.5 py-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10.5px] font-semibold text-ink">
                        Clip #{s.index}
                      </span>
                      <div className="flex gap-0.5">
                        <button
                          type="button"
                          onClick={() => onMoveScene(s.index, -1)}
                          className="text-[9px] text-muted hover:text-ink"
                        >
                          ←
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveScene(s.index, 1)}
                          className="text-[9px] text-muted hover:text-ink"
                        >
                          →
                        </button>
                      </div>
                    </div>
                    <div className="font-mono text-[10px] text-muted">
                      {((s.end_ms - s.start_ms) / 1000).toFixed(1)}s
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-3 mb-1.5 text-[11px] text-muted">A1 · {t("Giọng đọc", "Voiceover")}</div>
              <div className="flex h-8 items-center rounded-lg border border-line bg-rail px-3 font-mono text-[10.5px] text-muted">
                {narrationMs !== null ? t(`Giọng đọc · ${(narrationMs / 1000).toFixed(1)}s`, `Voiceover · ${(narrationMs / 1000).toFixed(1)}s`) : t("Chưa tạo giọng đọc", "No voiceover yet")}
              </div>
            </div>

            {/* Export Settings */}
            <div className="space-y-3 rounded-xl border border-line bg-canvas p-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] text-muted">{t("Độ phân giải", "Resolution")}</label>
                  <select
                    value={exportSettings.resolution}
                    onChange={(e) => onChangeExportSettings({ resolution: e.target.value as ExportSettings["resolution"] })}
                    className="w-full rounded-md border border-line bg-canvas px-2 py-1.5 text-[12px] text-ink"
                  >
                    <option value="720p">720p (Plus)</option>
                    <option value="1080p">1080p (Pro)</option>
                    <option value="4k">4K UHD (Ultra)</option>
                  </select>
                </div>
                <div className="flex flex-col justify-end">
                  <label className="flex cursor-pointer items-center gap-2 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[11.5px] text-ink">
                    <input
                      type="checkbox"
                      checked={exportSettings.audioDucking}
                      onChange={(e) => onChangeExportSettings({ audioDucking: e.target.checked })}
                      className="accent-ink"
                    />
                    <span>{t("Giảm nhạc nền khi đọc", "Lower music under the voice")}</span>
                  </label>
                </div>
              </div>

              <label className="block text-[11px] text-muted">
                <div className="mb-1 flex justify-between">
                  <span>{t("Âm lượng giọng đọc", "Voiceover volume")}</span>
                  <span className="font-mono">{Math.round(exportSettings.narrationVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.2"
                  max="1.8"
                  step="0.1"
                  value={exportSettings.narrationVolume}
                  onChange={(e) => onChangeExportSettings({ narrationVolume: parseFloat(e.target.value) })}
                  className="w-full accent-ink"
                />
              </label>

              <div>
                <label className="mb-1 block text-[11px] text-muted">{t("Đường dẫn file MP4", "MP4 file path")}</label>
                <div className="flex gap-2">
                  <input
                    value={exportSettings.outputPath}
                    onChange={(e) => onChangeExportSettings({ outputPath: e.target.value })}
                    className="min-w-0 flex-1 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[12px] text-ink"
                  />
                  <button
                    type="button"
                    onClick={onPickOutputPath}
                    className="shrink-0 rounded-md border border-line bg-hover px-2.5 py-1.5 text-[11px] text-ink"
                  >
                    {t("Chọn nơi lưu", "Save as")}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={onExportVideo}
              className="disabled:opacity-40 w-full rounded-lg bg-ink py-2.5 text-[12.5px] font-medium text-canvas hover:bg-ink/85"
            >
              {t("Xuất MP4", "Export MP4")} ({exportSettings.resolution.toUpperCase()} · {entitlements.hardwareAcceleration ? recommendedEncoder : "libx264"})
            </button>
            {exportRefusal(entitlements, exportSettings.resolution) && (
              <p className="text-[11.5px] text-muted">{exportRefusal(entitlements, exportSettings.resolution)}</p>
            )}

            {exportProgress !== null && (
              <div className="space-y-1">
                <div className="h-2 w-full overflow-hidden rounded-full bg-hover">
                  <div
                    className="h-full bg-ink transition-all duration-300"
                    style={{ width: `${exportProgress}%` }}
                  />
                </div>
                <div className="text-right font-mono text-[10.5px] text-ink">{exportProgress}%</div>
              </div>
            )}

            {exportStatus && (
              <div className="rounded-xl border border-line bg-canvas p-3 text-[12px] text-ink break-all">
                {exportStatus}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
