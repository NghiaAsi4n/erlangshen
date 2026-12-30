export interface SceneItem {
  index: number;
  start_ms: number;
  end_ms: number;
  summary: string;
  selected: boolean;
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

export interface ProjectChat {
  id: string;
  title: string;
  updatedAt: string;
  videoPath: string;
  messages: ChatMessage[];
  scenes: SceneItem[];
  scriptText: string;
}

export interface StudioProject {
  id: string;
  name: string;
  serverLabel: string;
  online: boolean;
  chats: ProjectChat[];
}

export type ArtifactTab = "scenes" | "script" | "voice" | "timeline";
