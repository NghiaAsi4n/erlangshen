import {
  ArrowUp,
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
import type { ArtifactTab, EngineCapabilities, ProjectChat, StudioProject } from "../types";
import { Menu, MenuDivider, MenuHeading, MenuItem } from "./Menu";

type Tone = NonNullable<ProjectChat["tone"]>;

export const TONE_LABELS: Record<Tone, string> = {
  cinematic: "Điện ảnh",
  dramatic: "Kịch tính",
  documentary: "Tài liệu",
  "fast-paced": "Nhịp nhanh",
};
const DURATIONS = [60, 90, 180, 300];
const PILL = "flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1 text-[13.5px] text-ink hover:bg-hover";

interface ComposerProps {
  prompt: string;
  placeholder: string;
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
            label="Đính kèm và lệnh nhanh"
            trigger={<Plus className="h-[18px] w-[18px]" />}
            triggerClassName="flex h-8 w-8 items-center justify-center rounded-lg text-ink hover:bg-hover"
            placement="bottom-full left-0 mb-1.5 w-[270px]"
          >
            {(close) => (
              <>
                <MenuItem icon={FolderOpen} label="Chọn video nguồn" onClick={() => { close(); onPickVideo(); }} />
                <MenuItem icon={Link2} label="Thêm từ YouTube" onClick={() => { close(); onOpenStudio("scenes"); }} />
                <MenuDivider />
                <MenuItem icon={Layers} label="Tách cảnh tự động" onClick={() => { close(); onSend("Phân tích và tách cảnh tự động cho video nguồn"); }} />
                <MenuItem icon={Sparkles} label={`Viết kịch bản tóm tắt ${duration}s`} onClick={() => { close(); onSend(`Viết kịch bản tóm tắt ${duration}s phong cách ${TONE_LABELS[tone].toLowerCase()}`); }} />
                <MenuItem icon={Mic} label="Tạo giọng đọc" onClick={() => { close(); onSend("Tạo giọng đọc tiếng Việt cho kịch bản hiện tại"); }} />
                <MenuItem icon={Scissors} label="Mở timeline và xuất video" onClick={() => { close(); onOpenStudio("timeline"); }} />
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
            title="Giọng đọc"
            aria-label="Giọng đọc"
            onClick={() => onOpenStudio("voice")}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink hover:bg-hover"
          >
            <Mic className="h-[18px] w-[18px]" />
          </button>
          <button
            type="button"
            title="Gửi"
            aria-label="Gửi"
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
          label="Chọn dự án"
          className="min-w-0"
          trigger={
            <>
              <Folder className="h-4 w-4 shrink-0" />
              <span className="truncate">{activeProject.name}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" />
            </>
          }
          triggerClassName={`${PILL} max-w-full`}
          placement="bottom-full left-0 mb-1.5"
        >
          {(close) =>
            projects.map((p) => (
              <MenuItem key={p.id} icon={Folder} label={p.name} checked={p.id === activeProject.id} onClick={() => { close(); onSelectProject(p); }} />
            ))
          }
        </Menu>

        <Menu
          label="Trạng thái Local Engine"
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
          placement="bottom-full left-0 mb-1.5"
        >
          {() => (
            <>
              <MenuHeading>Local Engine · {engine.online ? "đang chạy" : "chưa kết nối"}</MenuHeading>
              {engine.online && (
                <div className="space-y-1 px-2.5 pb-1.5 text-[13px]">
                  {tools.map((t) => (
                    <div key={t.label} className="flex justify-between gap-4">
                      <span>{t.label}</span>
                      <span className={t.ready ? "text-emerald-700" : "text-faint"}>{t.ready ? "Sẵn sàng" : "Chưa có"}</span>
                    </div>
                  ))}
                  <div className="flex justify-between gap-4">
                    <span>Bộ mã hoá</span>
                    <span className="font-mono text-[12px] text-muted">{engine.recommendedEncoder}</span>
                  </div>
                </div>
              )}
              <MenuItem icon={RefreshCw} label="Kiểm tra lại" onClick={onRefreshEngine} />
            </>
          )}
        </Menu>

        <span className="flex-1" />

        <Menu
          label="Phong cách, ngôn ngữ và thời lượng"
          className="shrink-0"
          trigger={
            <>
              <span>{TONE_LABELS[tone]}</span>
              <span className="text-faint">{duration}s</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" />
            </>
          }
          triggerClassName={PILL}
          placement="bottom-full right-0 mb-1.5"
        >
          {() => (
            <>
              <MenuHeading>Phong cách</MenuHeading>
              {(Object.keys(TONE_LABELS) as Tone[]).map((t) => (
                <MenuItem key={t} label={TONE_LABELS[t]} checked={t === tone} onClick={() => onChangeChat({ tone: t })} />
              ))}
              <MenuDivider />
              <MenuHeading>Ngôn ngữ kịch bản</MenuHeading>
              <MenuItem label="Tiếng Việt" checked={language === "vi"} onClick={() => onChangeChat({ language: "vi" })} />
              <MenuItem label="Tiếng Anh" checked={language === "en"} onClick={() => onChangeChat({ language: "en" })} />
              <MenuDivider />
              <MenuHeading>Thời lượng</MenuHeading>
              <div className="flex gap-1 px-1.5 pb-1">
                {DURATIONS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={d === duration}
                    onClick={() => onChangeChat({ targetDurationSec: d })}
                    className={`flex-1 rounded-lg py-1 text-[12.5px] ${d === duration ? "bg-active" : "hover:bg-hover"}`}
                  >
                    {d}s
                  </button>
                ))}
              </div>
            </>
          )}
        </Menu>
      </div>
    </div>
  );
}
