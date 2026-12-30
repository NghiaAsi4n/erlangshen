import { Film, Layers, Mic, Play, Scissors, Sparkles, X } from "lucide-react";
import type { ArtifactTab, SceneItem } from "../types";

interface StudioArtifactPanelProps {
  projectName: string;
  videoPath: string;
  tab: ArtifactTab;
  scenes: SceneItem[];
  scriptText: string;
  voiceId: string;
  voiceStatus: string | null;
  exportStatus: string | null;
  ffmpegReady: boolean;
  onChangeTab: (tab: ArtifactTab) => void;
  onClose: () => void;
  onToggleScene: (index: number) => void;
  onDetectScenes: () => void;
  onChangeScript: (val: string) => void;
  onGenerateScript: () => void;
  onChangeVoiceId: (val: string) => void;
  onSynthesizeVoice: () => void;
  onExportVideo: () => void;
}

export function StudioArtifactPanel({
  projectName,
  videoPath,
  tab,
  scenes,
  scriptText,
  voiceId,
  voiceStatus,
  exportStatus,
  ffmpegReady,
  onChangeTab,
  onClose,
  onToggleScene,
  onDetectScenes,
  onChangeScript,
  onGenerateScript,
  onChangeVoiceId,
  onSynthesizeVoice,
  onExportVideo,
}: StudioArtifactPanelProps) {
  const TABS: Array<{ id: ArtifactTab; label: string; icon: typeof Layers }> = [
    { id: "scenes", label: "Scenes", icon: Layers },
    { id: "script", label: "Script", icon: Sparkles },
    { id: "voice", label: "Voice", icon: Mic },
    { id: "timeline", label: "Timeline", icon: Scissors },
  ];

  const selectedScenes = scenes.filter((s) => s.selected);

  return (
    <aside className="flex h-full w-[440px] shrink-0 flex-col border-l border-white/[0.08] bg-[#161614]">
      {/* Artifact Header */}
      <div className="flex h-12 items-center justify-between border-b border-white/[0.07] px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Film className="h-4 w-4 shrink-0 text-[#d99b52]" />
          <span className="truncate text-[13px] font-medium text-[#ecebe6]">{projectName}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Đóng Studio Panel"
          className="rounded-md p-1 text-[#9c9a92] transition hover:bg-white/[0.06] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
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
            <div className="flex items-center justify-between">
              <div className="text-[12px] text-[#9c9a92]">
                Source: <span className="font-mono text-[11px] text-[#d6d4cd]">{videoPath}</span>
              </div>
              <button
                type="button"
                onClick={onDetectScenes}
                className="rounded-md bg-[#d99b52] px-2.5 py-1 text-[11.5px] font-semibold text-black hover:bg-[#e5b869]"
              >
                Scan Scenes
              </button>
            </div>

            <div className="space-y-2">
              {scenes.map((sc) => (
                <label
                  key={sc.index}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                    sc.selected
                      ? "border-[#d99b52]/40 bg-[#22211d]"
                      : "border-white/[0.07] bg-[#1b1a18] opacity-65"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={sc.selected}
                    onChange={() => onToggleScene(sc.index)}
                    className="mt-0.5 accent-[#d99b52]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] font-semibold text-[#e5b869]">
                        SCENE {String(sc.index).padStart(2, "0")}
                      </span>
                      <span className="font-mono text-[11px] text-[#9c9a92]">
                        {(sc.start_ms / 1000).toFixed(1)}s – {(sc.end_ms / 1000).toFixed(1)}s
                      </span>
                    </div>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-[#dedcd4]">{sc.summary}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>
        )}

        {tab === "script" && (
          <div className="flex h-full flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[12px] text-[#9c9a92]">AI Narration Script ({selectedScenes.length} scenes)</span>
              <button
                type="button"
                onClick={onGenerateScript}
                className="rounded-md bg-[#d99b52] px-3 py-1 text-[11.5px] font-semibold text-black hover:bg-[#e5b869]"
              >
                Regenerate
              </button>
            </div>
            <textarea
              value={scriptText}
              onChange={(e) => onChangeScript(e.target.value)}
              rows={18}
              placeholder="Kịch bản AI sẽ xuất hiện tại đây..."
              className="flex-1 resize-none rounded-xl border border-white/[0.09] bg-[#1e1d1b] p-3.5 text-[13px] leading-relaxed text-[#ecebe6] outline-none focus:border-[#d99b52]/50"
            />
          </div>
        )}

        {tab === "voice" && (
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[12px] text-[#9c9a92]">Giọng đọc (Vbee / Edge-TTS)</label>
              <select
                value={voiceId}
                onChange={(e) => onChangeVoiceId(e.target.value)}
                className="w-full rounded-lg border border-white/[0.1] bg-[#1e1d1b] px-3 py-2 text-[12.5px] text-[#ecebe6] outline-none focus:border-[#d99b52]/50"
              >
                <option value="hn_male_phuthang_news_48k-fhg">Vbee — Phú Thăng (Hà Nội · Nam)</option>
                <option value="sg_female_thaotrinh_dialog_48k-fhg">Vbee — Thảo Trinh (Sài Gòn · Nữ)</option>
                <option value="hn_female_maiphuong_vdts_48k-fhg">Vbee — Mai Phương (Kể chuyện)</option>
                <option value="en_us_cinematic_narrator">Edge-TTS — Christopher (Cinematic EN)</option>
              </select>
            </div>

            <button
              type="button"
              onClick={onSynthesizeVoice}
              className="inline-flex items-center gap-2 rounded-lg bg-[#d99b52] px-4 py-2 text-[12.5px] font-semibold text-black hover:bg-[#e5b869]"
            >
              <Play className="h-3.5 w-3.5" />
              Tổng hợp giọng đọc
            </button>

            {voiceStatus && (
              <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-[12px] text-emerald-200">
                {voiceStatus}
              </div>
            )}
          </div>
        )}

        {tab === "timeline" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-white/[0.08] bg-[#1c1b19] p-3">
              <div className="mb-2 flex items-center justify-between text-[11px] text-[#9c9a92]">
                <span>V1 · VIDEO TRACK ({selectedScenes.length} clips)</span>
                <span className="font-mono">FFmpeg: {ffmpegReady ? "Ready" : "Not installed"}</span>
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-2">
                {selectedScenes.map((s) => (
                  <div
                    key={s.index}
                    className="min-w-[104px] rounded-lg border border-[#d99b52]/40 bg-[#d99b52]/15 px-2.5 py-2"
                  >
                    <div className="font-mono text-[10.5px] font-semibold text-[#e5b869]">
                      Clip #{s.index}
                    </div>
                    <div className="font-mono text-[10px] text-[#c7c5bd]">
                      {((s.end_ms - s.start_ms) / 1000).toFixed(1)}s
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-3 mb-1.5 text-[11px] text-[#9c9a92]">A1 · NARRATION TRACK</div>
              <div className="h-8 rounded-lg border border-sky-400/30 bg-sky-400/10 px-3 flex items-center font-mono text-[10.5px] text-sky-200">
                {voiceStatus ? `Narration Ready · ${voiceId.slice(0, 22)}` : "Chưa tổng hợp audio narration"}
              </div>
            </div>

            <button
              type="button"
              onClick={onExportVideo}
              className="w-full rounded-lg bg-[#d99b52] py-2.5 text-[12.5px] font-semibold text-black hover:bg-[#e5b869]"
            >
              Export MP4 (Local FFmpeg)
            </button>

            {exportStatus && (
              <div className="rounded-xl border border-white/10 bg-[#22211e] p-3 text-[12px] text-[#e5b869]">
                {exportStatus}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
