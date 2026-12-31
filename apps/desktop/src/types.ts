export interface SceneItem {
  index: number;
  start_ms: number;
  end_ms: number;
  summary: string;
  selected: boolean;
  thumbnailUrl?: string;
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
  updatedAt: string;
  videoPath: string;
  youtubeUrl?: string;
  durationMs?: number;
  messages: ChatMessage[];
  scenes: SceneItem[];
  scriptText: string;
  tone?: "cinematic" | "dramatic" | "documentary" | "fast-paced";
  language?: "vi" | "en";
  targetDurationSec?: number;
  exportSettings?: ExportSettings;
  /** Synthesized voiceover saved by the local engine. */
  narration?: { path: string; durationMs: number };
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
