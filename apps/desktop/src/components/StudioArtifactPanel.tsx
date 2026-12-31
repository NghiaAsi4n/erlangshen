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

interface StudioArtifactPanelProps {
  projectName: string;
  videoPath: string;
  youtubeUrl: string;
  sceneThreshold: number;
  tab: ArtifactTab;
  scenes: SceneItem[];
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

export function StudioArtifactPanel({
  projectName,
  videoPath,
  youtubeUrl,
  sceneThreshold,
  tab,
  scenes,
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
    { id: "scenes", label: "Scenes", icon: Layers },
    { id: "script", label: "Script", icon: Sparkles },
    { id: "voice", label: "Voice", icon: Mic },
    { id: "timeline", label: "Timeline", icon: Scissors },
  ];

  const selectedScenes = scenes.filter((s) => s.selected);
  const totalDurationSec = selectedScenes.reduce((acc, s) => acc + Math.max(0, (s.end_ms - s.start_ms) / 1000), 0);
  const wordCount = scriptText.trim() ? scriptText.trim().split(/\s+/).length : 0;
  const estReadSec = Math.round(wordCount / (2.6 * voiceSpeed));

  return (
    <aside className="flex h-full w-[456px] shrink-0 flex-col border-l border-white/[0.08] bg-[#161614]">
      {/* Artifact Header */}
      <div className="flex h-12 items-center justify-between border-b border-white/[0.07] px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Film className="h-4 w-4 shrink-0 text-[#d99b52]" />
          <span className="truncate text-[13px] font-medium text-[#ecebe6]">{projectName}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Undo (Ctrl+Z)"
            className="rounded-md p-1 text-[#9c9a92] hover:bg-white/[0.06] hover:text-white disabled:opacity-30"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Redo (Ctrl+Shift+Z)"
            className="rounded-md p-1 text-[#9c9a92] hover:bg-white/[0.06] hover:text-white disabled:opacity-30"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Đóng Studio Panel"
            className="rounded-md p-1 text-[#9c9a92] transition hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Segmented Tab Strip */}
      <div className="flex gap-1 border-b border-white/[0.07] bg-[#121211] p-2">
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
                  ? "bg-[#282723] text-[#f4f3ef] shadow-sm"
                  : "text-[#9c9a92] hover:bg-white/[0.04] hover:text-[#ecebe6]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {tab === "scenes" && (
          <div className="space-y-3">
            {/* Local File Input */}
            <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#1c1b19] p-3">
              <div className="flex items-center gap-2">
                <input
                  value={videoPath}
                  onChange={(e) => onChangeVideoPath(e.target.value)}
                  placeholder="Đường dẫn file video cục bộ (.mp4/.mov/.mkv)"
                  className="min-w-0 flex-1 rounded-md border border-white/[0.08] bg-[#141413] px-2.5 py-1.5 font-mono text-[11px] text-[#ecebe6] outline-none"
                />
                <button
                  type="button"
                  onClick={onPickVideoFile}
                  title="Chọn file video"
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/[0.1] bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-[#ecebe6] hover:bg-white/[0.09]"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-[#d99b52]" />
                  Browse
                </button>
              </div>

              {/* YouTube URL Ingest */}
              <div className="flex items-center gap-2">
                <Link2 className="h-3.5 w-3.5 shrink-0 text-[#9c9a92]" />
                <input
                  value={youtubeUrl}
                  onChange={(e) => onChangeYoutubeUrl(e.target.value)}
                  placeholder="https://youtube.com/watch?v=..."
                  className="min-w-0 flex-1 rounded-md border border-white/[0.08] bg-[#141413] px-2.5 py-1.5 font-mono text-[11px] text-[#ecebe6] outline-none"
                />
                <button
                  type="button"
                  onClick={onIngestYoutube}
                  className="shrink-0 rounded-md border border-[#d99b52]/40 bg-[#d99b52]/15 px-2.5 py-1.5 text-[11px] font-medium text-[#e5b869] hover:bg-[#d99b52]/25"
                >
                  Probe YT
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <label className="flex flex-1 items-center gap-2 text-[11px] text-[#9c9a92]">
                  <span>Threshold: {sceneThreshold.toFixed(2)}</span>
                  <input
                    type="range"
                    min="0.05"
                    max="0.9"
                    step="0.05"
                    value={sceneThreshold}
                    onChange={(e) => onChangeThreshold(parseFloat(e.target.value))}
                    className="flex-1 accent-[#d99b52]"
                  />
                </label>
                <button
                  type="button"
                  onClick={onDetectScenes}
                  className="rounded-md bg-[#d99b52] px-2.5 py-1 text-[11.5px] font-semibold text-black hover:bg-[#e5b869]"
                >
                  Scan Scenes
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11.5px] text-[#9c9a92]">
              <span>
                {selectedScenes.length}/{scenes.length} selected · {totalDurationSec.toFixed(1)}s
              </span>
              <button
                type="button"
                onClick={onAddScene}
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-[#e5b869] hover:bg-white/[0.05]"
              >
                <Plus className="h-3 w-3" /> Add Scene
              </button>
            </div>

            <div className="space-y-2">
              {scenes.map((sc, i) => (
                <div
                  key={`${sc.index}-${i}`}
                  className={`rounded-xl border p-3 transition ${
                    sc.selected
                      ? "border-[#d99b52]/40 bg-[#22211d]"
                      : "border-white/[0.07] bg-[#1b1a18] opacity-65"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sc.selected}
                        onChange={() => onToggleScene(sc.index)}
                        className="accent-[#d99b52]"
                      />
                      <span className="font-mono text-[11px] font-semibold text-[#e5b869]">
                        SCENE {String(sc.index).padStart(2, "0")}
                      </span>
                    </label>
                    <div className="flex items-center gap-1">
                      <span className="mr-1 font-mono text-[10.5px] text-[#9c9a92]">
                        {(sc.start_ms / 1000).toFixed(1)}s – {(sc.end_ms / 1000).toFixed(1)}s
                      </span>
                      <button
                        type="button"
                        disabled={i === 0}
                        onClick={() => onMoveScene(sc.index, -1)}
                        className="rounded p-0.5 text-[#9c9a92] hover:bg-white/[0.08] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={i === scenes.length - 1}
                        onClick={() => onMoveScene(sc.index, 1)}
                        className="rounded p-0.5 text-[#9c9a92] hover:bg-white/[0.08] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveScene(sc.index)}
                        className="rounded p-0.5 text-[#9c9a92] hover:text-red-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <input
                    value={sc.summary}
                    onChange={(e) => onUpdateSceneSummary(sc.index, e.target.value)}
                    className="mt-2 w-full rounded border border-transparent bg-black/20 px-2 py-1 text-[12.5px] text-[#dedcd4] outline-none focus:border-[#d99b52]/40"
                  />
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
                className="rounded-lg border border-white/[0.1] bg-[#1e1d1b] px-2.5 py-1.5 text-[12px] text-[#ecebe6] outline-none"
              >
                <option value="cinematic">Tone: Cinematic</option>
                <option value="dramatic">Tone: Dramatic</option>
                <option value="documentary">Tone: Documentary</option>
                <option value="fast-paced">Tone: Fast-paced</option>
              </select>
              <select
                value={language}
                onChange={(e) => onChangeLanguage(e.target.value as typeof language)}
                className="rounded-lg border border-white/[0.1] bg-[#1e1d1b] px-2.5 py-1.5 text-[12px] text-[#ecebe6] outline-none"
              >
                <option value="vi">Language: Tiếng Việt</option>
                <option value="en">Language: English</option>
              </select>
            </div>

            {presets.length > 0 && (
              <select
                value={selectedPresetId}
                onChange={(e) => onChangePreset(e.target.value)}
                className="rounded-lg border border-white/[0.1] bg-[#1e1d1b] px-2.5 py-1.5 text-[12px] text-[#ecebe6] outline-none"
              >
                <option value="">No narrative preset</option>
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name} ({p.default_tempo}x)
                  </option>
                ))}
              </select>
            )}

            <div className="flex items-center justify-between gap-3 text-[11.5px] text-[#9c9a92]">
              <label className="flex flex-1 items-center gap-2">
                <span>Target: {targetDurationSec}s</span>
                <input
                  type="range"
                  min="30"
                  max="600"
                  step="15"
                  value={targetDurationSec}
                  onChange={(e) => onChangeTargetDuration(parseInt(e.target.value, 10))}
                  className="flex-1 accent-[#d99b52]"
                />
              </label>
              <button
                type="button"
                onClick={onGenerateScript}
                className="rounded-md bg-[#d99b52] px-3 py-1 text-[11.5px] font-semibold text-black hover:bg-[#e5b869]"
              >
                Generate Script
              </button>
            </div>

            <textarea
              value={scriptText}
              onChange={(e) => onChangeScript(e.target.value)}
              rows={16}
              placeholder="Kịch bản AI sẽ xuất hiện tại đây..."
              className="flex-1 resize-none rounded-xl border border-white/[0.09] bg-[#1e1d1b] p-3.5 text-[13px] leading-relaxed text-[#ecebe6] outline-none focus:border-[#d99b52]/50"
            />
            <div className="flex justify-between font-mono text-[10.5px] text-[#7c7a73]">
              <span>{wordCount} words · {selectedScenes.length} scenes</span>
              <span>Est. narration: ~{estReadSec}s @ {voiceSpeed.toFixed(2)}x</span>
            </div>
          </div>
        )}

        {tab === "voice" && (
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[12px] text-[#9c9a92]">Giọng đọc (Vbee / Edge-TTS)</label>
              <select
                value={voiceId}
                onChange={(e) => {
                  const opt = voices.find((v) => v.id === e.target.value);
                  onChangeVoiceId(e.target.value, opt?.provider ?? voiceProvider);
                }}
                className="w-full rounded-lg border border-white/[0.1] bg-[#1e1d1b] px-3 py-2 text-[12.5px] text-[#ecebe6] outline-none focus:border-[#d99b52]/50"
              >
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 flex justify-between text-[12px] text-[#9c9a92]">
                <span>Tốc độ đọc (Prosody Speed)</span>
                <span className="font-mono text-[#e5b869]">{voiceSpeed.toFixed(2)}x</span>
              </label>
              <input
                type="range"
                min="0.6"
                max="1.6"
                step="0.05"
                value={voiceSpeed}
                onChange={(e) => onChangeVoiceSpeed(parseFloat(e.target.value))}
                className="w-full accent-[#d99b52]"
              />
            </div>

            <button
              type="button"
              onClick={onSynthesizeVoice}
              className="inline-flex items-center gap-2 rounded-lg bg-[#d99b52] px-4 py-2 text-[12.5px] font-semibold text-black hover:bg-[#e5b869]"
            >
              <Play className="h-3.5 w-3.5" />
              Tổng hợp giọng đọc ({voiceProvider})
            </button>

            {voiceStatus && (
              <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-[12px] text-emerald-200">
                {voiceStatus}
              </div>
            )}

            {voiceAudioUrl && (
              <div className="rounded-xl border border-white/[0.1] bg-[#1c1b19] p-3">
                <div className="mb-2 text-[11px] text-[#9c9a92]">Preview Audio</div>
                <audio controls src={voiceAudioUrl} className="w-full h-9" />
              </div>
            )}
          </div>
        )}

        {tab === "timeline" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-white/[0.08] bg-[#1c1b19] p-3">
              <div className="mb-2 flex items-center justify-between text-[11px] text-[#9c9a92]">
                <span>V1 · VIDEO TRACK ({selectedScenes.length} clips · {totalDurationSec.toFixed(1)}s)</span>
                <span className="font-mono">{ffmpegReady ? recommendedEncoder : "FFmpeg missing"}</span>
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-2">
                {selectedScenes.map((s, idx) => (
                  <div
                    key={`${s.index}-${idx}`}
                    className="min-w-[112px] rounded-lg border border-[#d99b52]/40 bg-[#d99b52]/15 px-2.5 py-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10.5px] font-semibold text-[#e5b869]">
                        Clip #{s.index}
                      </span>
                      <div className="flex gap-0.5">
                        <button
                          type="button"
                          onClick={() => onMoveScene(s.index, -1)}
                          className="text-[9px] text-[#e5b869]/80 hover:text-white"
                        >
                          ←
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveScene(s.index, 1)}
                          className="text-[9px] text-[#e5b869]/80 hover:text-white"
                        >
                          →
                        </button>
                      </div>
                    </div>
                    <div className="font-mono text-[10px] text-[#c7c5bd]">
                      {((s.end_ms - s.start_ms) / 1000).toFixed(1)}s
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-3 mb-1.5 text-[11px] text-[#9c9a92]">A1 · NARRATION TRACK</div>
              <div className="flex h-8 items-center rounded-lg border border-sky-400/30 bg-sky-400/10 px-3 font-mono text-[10.5px] text-sky-200">
                {narrationMs !== null ? `Narration · ${(narrationMs / 1000).toFixed(1)}s` : "Chưa tổng hợp audio narration"}
              </div>
            </div>

            {/* Export Settings */}
            <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#1c1b19] p-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] text-[#9c9a92]">Resolution</label>
                  <select
                    value={exportSettings.resolution}
                    onChange={(e) => onChangeExportSettings({ resolution: e.target.value as ExportSettings["resolution"] })}
                    className="w-full rounded-md border border-white/[0.1] bg-[#141413] px-2 py-1.5 text-[12px] text-[#ecebe6]"
                  >
                    <option value="720p">720p (Plus)</option>
                    <option value="1080p">1080p (Pro)</option>
                    <option value="4k">4K UHD (Ultra)</option>
                  </select>
                </div>
                <div className="flex flex-col justify-end">
                  <label className="flex cursor-pointer items-center gap-2 rounded-md border border-white/[0.08] bg-[#141413] px-2.5 py-1.5 text-[11.5px] text-[#ecebe6]">
                    <input
                      type="checkbox"
                      checked={exportSettings.audioDucking}
                      onChange={(e) => onChangeExportSettings({ audioDucking: e.target.checked })}
                      className="accent-[#d99b52]"
                    />
                    <span>Audio Ducking</span>
                  </label>
                </div>
              </div>

              <label className="block text-[11px] text-[#9c9a92]">
                <div className="mb-1 flex justify-between">
                  <span>Narration Volume</span>
                  <span className="font-mono">{Math.round(exportSettings.narrationVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.2"
                  max="1.8"
                  step="0.1"
                  value={exportSettings.narrationVolume}
                  onChange={(e) => onChangeExportSettings({ narrationVolume: parseFloat(e.target.value) })}
                  className="w-full accent-[#d99b52]"
                />
              </label>

              <div>
                <label className="mb-1 block text-[11px] text-[#9c9a92]">Output MP4 Path</label>
                <input
                  value={exportSettings.outputPath}
                  onChange={(e) => onChangeExportSettings({ outputPath: e.target.value })}
                  className="w-full rounded-md border border-white/[0.08] bg-[#141413] px-2.5 py-1.5 font-mono text-[11px] text-[#ecebe6]"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={onExportVideo}
              className="w-full rounded-lg bg-[#d99b52] py-2.5 text-[12.5px] font-semibold text-black hover:bg-[#e5b869]"
            >
              Export MP4 ({exportSettings.resolution.toUpperCase()} · {recommendedEncoder})
            </button>

            {exportProgress !== null && (
              <div className="space-y-1">
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className="h-full bg-[#d99b52] transition-all duration-300"
                    style={{ width: `${exportProgress}%` }}
                  />
                </div>
                <div className="text-right font-mono text-[10.5px] text-[#e5b869]">{exportProgress}%</div>
              </div>
            )}

            {exportStatus && (
              <div className="rounded-xl border border-white/10 bg-[#22211e] p-3 text-[12px] text-[#e5b869] break-all">
                {exportStatus}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
