import {
  ArrowUp,
  Captions,
  ChevronDown,
  Folder,
  FolderOpen,
  Laptop,
  Layers,
  Link2,
  Mic,
  Plus,
  RefreshCw,
  Scissors,
  Sparkles,
} from "lucide-react";
import { t } from "../i18n";
import type { ArtifactTab, EngineCapabilities, ProjectChat, StudioProject } from "../types";
import { Menu, MenuDivider, MenuHeading, MenuItem } from "./Menu";

type Tone = NonNullable<ProjectChat["tone"]>;

const TONES: Tone[] = ["cinematic", "dramatic", "documentary", "fast-paced"];

export function toneLabel(tone: Tone): string {
  return {
    cinematic: t("Điện ảnh", "Cinematic"),
    dramatic: t("Kịch tính", "Dramatic"),
    documentary: t("Tài liệu", "Documentary"),
    "fast-paced": t("Nhịp nhanh", "Fast-paced"),
  }[tone];
}
const DURATIONS = [60, 90, 180, 300];
const PILL = "flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1 text-[13.5px] text-ink hover:bg-hover";

interface SegmentsProps<T> {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}

function Segments<T extends string | number>({ options, value, onChange }: SegmentsProps<T>) {
  return (
    <div className="flex gap-1 px-1.5 pb-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`flex-1 rounded-lg px-1 py-1.5 text-[12.5px] whitespace-nowrap ${o.value === value ? "bg-active" : "hover:bg-hover"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

interface ComposerProps {
  prompt: string;
  placeholder: string;
  /** Where menus open: below on the start screen, above once the composer sits at the window bottom. */
  menuSide: "top" | "bottom";
  sending: boolean;
  projects: StudioProject[];
  activeProject: StudioProject;
  chat: ProjectChat;
  engine: EngineCapabilities;
  onChangePrompt: (value: string) => void;
  onSend: (text?: string) => void;
  onSelectProject: (project: StudioProject) => void;
  onPickVideo: () => void;
  onOpenStudio: (tab: ArtifactTab) => void;
  onRefreshEngine: () => void;
  onChangeChat: (patch: Partial<Pick<ProjectChat, "tone" | "language" | "targetDurationSec">>) => void;
}

export function Composer({
  prompt,
  placeholder,
  menuSide,
  sending,
  projects,
  activeProject,
  chat,
  engine,
  onChangePrompt,
  onSend,
  onSelectProject,
  onPickVideo,
  onOpenStudio,
  onRefreshEngine,
  onChangeChat,
}: ComposerProps) {
  const tone = chat.tone ?? "cinematic";
  const language = chat.language ?? "vi";
  const duration = chat.targetDurationSec ?? 90;
  const tools = [
    { label: "FFmpeg", ready: engine.ffmpegAvailable },
    { label: "yt-dlp", ready: engine.ytDlpAvailable },
    { label: "Whisper", ready: engine.whisperAvailable },
  ];

  return (
    <div className="w-full">
      <div className="rounded-2xl border border-[#dcdcd8] bg-canvas p-3 shadow-[0_2px_10px_rgba(0,0,0,0.05)] focus-within:border-[#c4c4bf]">
        <textarea
          rows={2}
          value={prompt}
          aria-label={placeholder}
          onChange={(e) => onChangePrompt(e.target.value)}
          onKeyDown={(e) => {
            // Enter also confirms a word while a Vietnamese or CJK input method is composing
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onSend();
            }
          }}
          placeholder={placeholder}
          className="field-sizing-content max-h-48 w-full resize-none bg-transparent px-1.5 text-[14.5px] leading-relaxed text-ink placeholder-faint outline-none"
        />
        <div className="mt-1 flex items-center gap-1">
          <Menu
            label={t("Đính kèm và lệnh nhanh", "Attachments and quick commands")}
            trigger={<Plus className="h-[18px] w-[18px]" />}
            triggerClassName="flex h-8 w-8 items-center justify-center rounded-lg text-ink hover:bg-hover"
            side={menuSide}
            popoverClassName="w-[270px]"
          >
            {(close) => (
              <>
                <MenuItem icon={FolderOpen} label={t("Chọn video nguồn", "Choose a source video")} onClick={() => { close(); onPickVideo(); }} />
                <MenuItem icon={Link2} label={t("Thêm từ YouTube", "Add from YouTube")} onClick={() => { close(); onOpenStudio("scenes"); }} />
                <MenuDivider />
                <MenuItem icon={Layers} label={t("Tách cảnh tự động", "Detect scenes")} onClick={() => { close(); onSend(t("Phân tích và tách cảnh tự động cho video nguồn", "Detect the scenes of the source video")); }} />
                <MenuItem icon={Captions} label={t("Nghe lời thoại của phim", "Listen to the dialogue")} onClick={() => { close(); onSend(t("Nhận dạng lời thoại của phim", "Recognise the dialogue of the film")); }} />
                <MenuItem icon={Sparkles} label={t(`Viết kịch bản tóm tắt ${duration}s`, `Write a ${duration}s recap script`)} onClick={() => { close(); onSend(t(`Viết kịch bản tóm tắt ${duration}s phong cách ${toneLabel(tone).toLowerCase()}`, `Write a ${duration}s recap script in a ${toneLabel(tone).toLowerCase()} style`)); }} />
                <MenuItem icon={Mic} label={t("Tạo giọng đọc", "Create a voiceover")} onClick={() => { close(); onSend(t("Tạo giọng đọc tiếng Việt cho kịch bản hiện tại", "Create a voiceover for the current script")); }} />
                <MenuItem icon={Scissors} label={t("Mở timeline và xuất video", "Open the timeline and export")} onClick={() => { close(); onOpenStudio("timeline"); }} />
              </>
            )}
          </Menu>
          {chat.videoPath && (
            <button
              type="button"
              title={chat.videoPath}
              onClick={() => onOpenStudio("scenes")}
              className="min-w-0 truncate rounded-lg bg-hover px-2 py-1 text-[12px] text-muted hover:text-ink"
            >
              {chat.videoPath.split(/[\\/]/).pop()}
            </button>
          )}
          <span className="flex-1" />
          <button
            type="button"
            title={t("Giọng đọc", "Voiceover")}
            aria-label={t("Giọng đọc", "Voiceover")}
            onClick={() => onOpenStudio("voice")}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink hover:bg-hover"
          >
            <Mic className="h-[18px] w-[18px]" />
          </button>
          <button
            type="button"
            title={t("Gửi", "Send")}
            aria-label={t("Gửi", "Send")}
            disabled={!prompt.trim() || sending}
            onClick={() => onSend()}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ink text-white hover:bg-ink/85 disabled:bg-active disabled:text-faint"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-2 flex items-center gap-1 px-1">
        <Menu
          label={t("Chọn dự án", "Choose a project")}
          className="min-w-0"
          trigger={
            <>
              <Folder className="h-4 w-4 shrink-0" />
              <span className="truncate">{activeProject.name}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" />
            </>
          }
          triggerClassName={`${PILL} max-w-full`}
          side={menuSide}
        >
          {(close) =>
            projects.map((p) => (
              <MenuItem key={p.id} icon={Folder} label={p.name} checked={p.id === activeProject.id} onClick={() => { close(); onSelectProject(p); }} />
            ))
          }
        </Menu>

        <Menu
          label={t("Trạng thái Local Engine", "Local Engine status")}
          className="shrink-0"
          trigger={
            <>
              <Laptop className="h-4 w-4 shrink-0" />
              <span>Local</span>
              <span className={`h-1.5 w-1.5 rounded-full ${engine.online ? "bg-emerald-600" : "bg-amber-500"}`} />
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" />
            </>
          }
          triggerClassName={PILL}
          side={menuSide}
        >
          {() => (
            <>
              <MenuHeading>Local Engine · {engine.online ? t("đang chạy", "running") : t("chưa kết nối", "not connected")}</MenuHeading>
              {engine.online && (
                <div className="space-y-1 px-2.5 pb-1.5 text-[13px]">
                  {tools.map((tool) => (
                    <div key={tool.label} className="flex justify-between gap-4">
                      <span>{tool.label}</span>
                      <span className={tool.ready ? "text-emerald-700" : "text-faint"}>{tool.ready ? t("Sẵn sàng", "Ready") : t("Chưa có", "Missing")}</span>
                    </div>
                  ))}
                  <div className="flex justify-between gap-4">
                    <span>{t("Bộ mã hoá", "Encoder")}</span>
                    <span className="font-mono text-[12px] text-muted">{engine.recommendedEncoder}</span>
                  </div>
                </div>
              )}
              <MenuItem icon={RefreshCw} label={t("Kiểm tra lại", "Check again")} onClick={onRefreshEngine} />
            </>
          )}
        </Menu>

        <span className="flex-1" />

        <Menu
          label={t("Phong cách, ngôn ngữ và thời lượng", "Style, language and length")}
          className="shrink-0"
          trigger={
            <>
              <span>{toneLabel(tone)}</span>
              <span className="text-faint">{duration}s</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" />
            </>
          }
          triggerClassName={PILL}
          side={menuSide}
          align="right"
          popoverClassName="w-[340px]"
        >
          {() => (
            <>
              <MenuHeading>{t("Phong cách", "Style")}</MenuHeading>
              <Segments
                options={TONES.map((value) => ({ value, label: toneLabel(value) }))}
                value={tone}
                onChange={(value) => onChangeChat({ tone: value })}
              />
              <MenuHeading>{t("Ngôn ngữ kịch bản", "Script language")}</MenuHeading>
              <Segments
                options={[{ value: "vi" as const, label: t("Tiếng Việt", "Vietnamese") }, { value: "en" as const, label: t("Tiếng Anh", "English") }]}
                value={language}
                onChange={(value) => onChangeChat({ language: value })}
              />
              <MenuHeading>{t("Thời lượng", "Length")}</MenuHeading>
              <Segments
                options={DURATIONS.map((value) => ({ value, label: `${value}s` }))}
                value={duration}
                onChange={(value) => onChangeChat({ targetDurationSec: value })}
              />
            </>
          )}
        </Menu>
      </div>
    </div>
  );
}
