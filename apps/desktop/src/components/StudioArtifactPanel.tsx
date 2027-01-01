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
import { exportRefusal, sceneDialogue } from "../studio";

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
    { id: "scenes", label: "Cảnh", icon: Layers },
    { id: "script", label: "Kịch bản", icon: Sparkles },
    { id: "voice", label: "Giọng đọc", icon: Mic },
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
            title="Hoàn tác (Ctrl+Z)"
            className="rounded-md p-1 text-muted hover:bg-hover hover:text-ink disabled:opacity-30"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Làm lại (Ctrl+Shift+Z)"
            className="rounded-md p-1 text-muted hover:bg-hover hover:text-ink disabled:opacity-30"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Đóng Studio"
            className="rounded-md p-1 text-muted transition hover:bg-hover hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Segmented Tab Strip */}
      <div className="flex gap-1 border-b border-line bg-canvas p-2">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = t.id === tab;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeTab(t.id)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-[12px] font-medium transition ${
                active
                  ? "bg-active text-ink"
                  : "text-muted hover:bg-hover hover:text-ink"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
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
                  placeholder="Đường dẫn file video cục bộ (.mp4/.mov/.mkv)"
                  className="min-w-0 flex-1 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none"
                />
                <button
                  type="button"
                  onClick={onPickVideoFile}
                  title="Chọn file video"
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-line bg-hover px-2.5 py-1.5 text-[11px] text-ink hover:bg-hover"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-muted" />
                  Chọn file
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
                  Tải về
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <label className="flex flex-1 items-center gap-2 text-[11px] text-muted">
                  <span>Ngưỡng: {sceneThreshold.toFixed(2)}</span>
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
                  className="disabled:opacity-40 rounded-md bg-ink px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-ink/85"
                >
                  Tách cảnh
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas p-3 text-[11.5px] text-muted">
              <span>
                Lời thoại:{" "}
                {dialogue ? (dialogue.length ? `${dialogue.length} câu` : "phim không có lời thoại") : "chưa có"}
              </span>
              <span className="flex gap-1.5">
                <button
                  type="button"
                  disabled={busy || !videoPath}
                  onClick={onImportSubtitles}
                  className="rounded-md border border-line px-2.5 py-1 text-[11px] text-ink hover:bg-hover disabled:opacity-40"
                >
                  Nhập phụ đề
                </button>
                <button
                  type="button"
                  disabled={busy || !videoPath}
                  onClick={onRecognizeDialogue}
                  title="Nhận dạng ngay trên máy này. Lần đầu cần tải bộ nhận dạng khoảng 500 MB."
                  className="rounded-md bg-ink px-2.5 py-1 text-[11px] font-medium text-white hover:bg-ink/85 disabled:opacity-40"
                >
                  Nghe lời thoại
                </button>
              </span>
            </div>

            <div className="flex items-center justify-between text-[11.5px] text-muted">
              <span>
                {selectedScenes.length}/{scenes.length} cảnh đã chọn · {totalDurationSec.toFixed(1)}s
              </span>
              <button
                type="button"
                onClick={onAddScene}
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-ink hover:bg-hover"
              >
                <Plus className="h-3 w-3" /> Thêm cảnh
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
                        Cảnh {String(sc.index).padStart(2, "0")}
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
                        aria-label={`Đưa cảnh ${sc.index} lên`}
                        className="rounded p-0.5 text-muted hover:bg-hover disabled:opacity-30"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={i === scenes.length - 1}
                        onClick={() => onMoveScene(sc.index, 1)}
                        aria-label={`Đưa cảnh ${sc.index} xuống`}
                        className="rounded p-0.5 text-muted hover:bg-hover disabled:opacity-30"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveScene(sc.index)}
                        aria-label={`Xoá cảnh ${sc.index}`}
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
                      aria-label={`Ghi chú cảnh ${sc.index}`}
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
                <option value="cinematic">Phong cách: Điện ảnh</option>
                <option value="dramatic">Phong cách: Kịch tính</option>
                <option value="documentary">Phong cách: Tài liệu</option>
                <option value="fast-paced">Phong cách: Nhịp nhanh</option>
              </select>
              <select
                value={language}
                onChange={(e) => onChangeLanguage(e.target.value as typeof language)}
                className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none"
              >
                <option value="vi">Ngôn ngữ: Tiếng Việt</option>
                <option value="en">Ngôn ngữ: Tiếng Anh</option>
              </select>
            </div>

            {presets.length > 0 && (
              <select
                value={selectedPresetId}
                onChange={(e) => onChangePreset(e.target.value)}
                className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none"
              >
                <option value="">Không dùng preset</option>
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name} ({p.default_tempo}x)
                  </option>
                ))}
              </select>
            )}

            <div className="flex items-center justify-between gap-3 text-[11.5px] text-muted">
              <label className="flex flex-1 items-center gap-2">
                <span>Thời lượng: {targetDurationSec}s</span>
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
                className="disabled:opacity-40 rounded-md bg-ink px-3 py-1 text-[11.5px] font-medium text-white hover:bg-ink/85"
              >
                Viết kịch bản
              </button>
            </div>

            <textarea
              value={scriptText}
              onChange={(e) => onChangeScript(e.target.value)}
              rows={16}
              placeholder="Kịch bản AI sẽ xuất hiện tại đây..."
              className="flex-1 resize-none rounded-xl border border-line bg-canvas p-3.5 text-[13px] leading-relaxed text-ink outline-none focus:border-ink/40"
            />
            <div className="flex justify-between font-mono text-[10.5px] text-faint">
              <span>{wordCount} từ · {selectedScenes.length} cảnh</span>
              <span>Thời gian đọc: ~{estReadSec}s @ {voiceSpeed.toFixed(2)}x</span>
            </div>
          </div>
        )}

        {tab === "voice" && (
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[12px] text-muted">Giọng đọc (Vbee / Edge-TTS)</label>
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
                    {v.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 flex justify-between text-[12px] text-muted">
                <span>Tốc độ đọc</span>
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
              className="disabled:opacity-40 inline-flex items-center gap-2 rounded-lg bg-ink px-4 py-2 text-[12.5px] font-medium text-white hover:bg-ink/85"
            >
              <Play className="h-3.5 w-3.5" />
              Tổng hợp giọng đọc ({voiceProvider})
            </button>

            {voiceStatus && (
              <div className="rounded-xl border border-line bg-rail p-3 text-[12px] text-ink">
                {voiceStatus}
              </div>
            )}

            {voiceAudioUrl && (
              <div className="rounded-xl border border-line bg-canvas p-3">
                <div className="mb-2 text-[11px] text-muted">Nghe thử</div>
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
                <span className="font-mono">{ffmpegReady ? recommendedEncoder : "Chưa có FFmpeg"}</span>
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

              <div className="mt-3 mb-1.5 text-[11px] text-muted">A1 · Giọng đọc</div>
              <div className="flex h-8 items-center rounded-lg border border-line bg-rail px-3 font-mono text-[10.5px] text-muted">
                {narrationMs !== null ? `Giọng đọc · ${(narrationMs / 1000).toFixed(1)}s` : "Chưa tạo giọng đọc"}
              </div>
            </div>

            {/* Export Settings */}
            <div className="space-y-3 rounded-xl border border-line bg-canvas p-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] text-muted">Độ phân giải</label>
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
                    <span>Giảm nhạc nền khi đọc</span>
                  </label>
                </div>
              </div>

              <label className="block text-[11px] text-muted">
                <div className="mb-1 flex justify-between">
                  <span>Âm lượng giọng đọc</span>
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
                <label className="mb-1 block text-[11px] text-muted">Đường dẫn file MP4</label>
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
                    Chọn nơi lưu
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={onExportVideo}
              className="disabled:opacity-40 w-full rounded-lg bg-ink py-2.5 text-[12.5px] font-medium text-white hover:bg-ink/85"
            >
              Xuất MP4 ({exportSettings.resolution.toUpperCase()} · {entitlements.hardwareAcceleration ? recommendedEncoder : "libx264"})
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
