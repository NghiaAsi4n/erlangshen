export interface SceneItem {
  index: number;
  start_ms: number;
  end_ms: number;
  summary: string;
  selected: boolean;
}

/** The voiceover of one scene. */
export interface NarrationPart {
  scene: number;
  path: string;
  durationMs: number;
}

/** One spoken line of the film, from speech recognition or a subtitle file. */
export interface DialogueLine {
  start_ms: number;
  end_ms: number;
  text: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: string;
  artifactCard?: {
    title: string;
    subtitle: string;
    tab: ArtifactTab;
  };
}

export interface ExportSettings {
  resolution: "720p" | "1080p" | "4k";
  audioDucking: boolean;
  narrationVolume: number;
  outputPath: string;
}

export interface ProjectChat {
  id: string;
  title: string;
  /** The user chose the title, so the app must not replace it. */
  renamed?: boolean;
  pinned?: boolean;
  unread?: boolean;
  archived?: boolean;
  updatedAt: string;
  videoPath: string;
  youtubeUrl?: string;
  durationMs?: number;
  messages: ChatMessage[];
  scenes: SceneItem[];
  /** Missing until the film has been listened to; empty when nobody speaks. */
  dialogue?: DialogueLine[];
  scriptText: string;
  tone?: "cinematic" | "dramatic" | "documentary" | "fast-paced";
  language?: "vi" | "en";
  targetDurationSec?: number;
  exportSettings?: ExportSettings;
  /** Synthesized voiceover saved by the local engine: one recording per scene, or a single one for the whole film. */
  narration?: { durationMs: number; path?: string; parts?: NarrationPart[] };
}

export interface StudioProject {
  id: string;
  name: string;
  serverLabel: string;
  online: boolean;
  chats: ProjectChat[];
}

export interface EngineCapabilities {
  online: boolean;
  ffmpegAvailable: boolean;
  ffprobeAvailable: boolean;
  ytDlpAvailable: boolean;
  whisperAvailable: boolean;
  recommendedEncoder: string;
  hwEncoders: string[];
}

export interface VoiceOption {
  id: string;
  name: string;
  lang: string;
  provider: "vbee" | "edge-tts";
}

/** An AI model the server can write scripts with. */
export interface ModelOption {
  id: string;
  provider: string;
  /** How long it can think before it writes. Empty when that cannot be set. */
  efforts: Effort[];
}

export type Effort = "low" | "medium" | "high";

export interface PresetOption {
  id: string;
  code: string;
  name: string;
  genre: string;
  tone: "cinematic" | "dramatic" | "documentary" | "fast-paced";
  default_tempo: number;
  description: string;
  prompt_template: string;
}

export type ArtifactTab = "scenes" | "script" | "voice" | "timeline";
