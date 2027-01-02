import type { ExportResolution, PlanEntitlements } from "@erlangshen/contracts";
import { locale, t } from "./i18n";
import type { DialogueLine, ProjectChat, SceneItem, StudioProject } from "./types";

const MAX_TRANSCRIPT_CHARS = 4000; // the limit ai-gateway-service sets per scene

/** What is said in a scene. A line belongs to the scene that holds its middle. */
export function sceneDialogue(scene: Pick<SceneItem, "start_ms" | "end_ms">, lines: DialogueLine[] = []): string {
  return lines
    .filter((l) => {
      const middle = (l.start_ms + l.end_ms) / 2;
      return middle >= scene.start_ms && middle < scene.end_ms;
    })
    .map((l) => l.text)
    .join(" ")
    .slice(0, MAX_TRANSCRIPT_CHARS);
}

/**
 * The narration of each selected scene, or null when the script cannot be matched to them.
 * A script has one paragraph per scene, in the order of the timeline.
 */
export function narrationByScene(script: string, scenes: SceneItem[]): Array<{ scene: SceneItem; text: string }> | null {
  const paragraphs = script.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const selected = scenes.filter((s) => s.selected);
  if (!paragraphs.length || paragraphs.length !== selected.length) return null;
  return selected.map((scene, i) => ({ scene, text: paragraphs[i] }));
}

export type Intent = "scenes" | "dialogue" | "script" | "voice";

/** The chat box runs one of four studio steps; anything unclear is a request for a script. */
export function readIntent(message: string): Intent {
  const text = message.toLowerCase();
  if (/\b(viết|write)\b/.test(text)) return "script";
  if (/giọng|lồng tiếng|voice|vbee/.test(text)) return "voice";
  if (/lời thoại|phụ đề|dialogue|subtitle/.test(text)) return "dialogue";
  if (/cảnh|scene/.test(text) && !/kịch bản|script/.test(text)) return "scenes";
  return "script";
}

const RESOLUTIONS: ExportResolution[] = ["720p", "1080p", "4k"];

/** Why the plan does not allow this export, or null when it does. */
export function exportRefusal(plan: PlanEntitlements, resolution: ExportResolution): string | null {
  if (!plan.mp4Export) return t("Gói Free chưa gồm xuất MP4. Hãy nâng cấp lên gói Plus trở lên.", "The Free plan does not include MP4 export. Upgrade to Plus or higher.");
  if (RESOLUTIONS.indexOf(resolution) > RESOLUTIONS.indexOf(plan.maxExportResolution)) {
    return t(`Gói hiện tại xuất tối đa ${plan.maxExportResolution}. Hãy chọn độ phân giải thấp hơn hoặc nâng cấp gói.`, `Your plan exports up to ${plan.maxExportResolution}. Choose a lower resolution or upgrade your plan.`);
  }
  return null;
}

/** Importing one file twice used to give two projects the same id, so deleting one removed both. */
export function withUniqueIds(projects: StudioProject[]): StudioProject[] {
  const seen = new Set<string>();
  return projects.map((project, index) => {
    const unique = (id: string) => {
      const next = seen.has(id) ? `${id}_${index}` : id;
      seen.add(next);
      return next;
    };
    return { ...project, id: unique(project.id), chats: project.chats.map((chat) => ({ ...chat, id: unique(chat.id) })) };
  });
}

/** Compares versions such as 0.9.0 and 0.10.0 by number. */
export function isOlderVersion(version: string, minimum: string): boolean {
  const [a, b] = [version, minimum].map((v) => v.split(".").map(Number));
  const i = b.findIndex((n, k) => n !== (a[k] ?? 0));
  return i >= 0 && (a[i] ?? 0) < b[i];
}

export interface Quota {
  remaining: number;
  limit: number;
}

/** How much of this month's AI credits is used. The server starts a new count on the first of each month. */
export function quotaUsage({ remaining, limit }: Quota, now: Date): { percent: number; resets: string } {
  const percent = limit > 0 ? Math.min(100, Math.round(((limit - remaining) / limit) * 100)) : 100;
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return { percent, resets: t(`1/${next.getMonth() + 1}`, next.toLocaleDateString("en-US", { month: "short", day: "numeric" })) };
}

/** Names the app or the AI gateway gives, as opposed to names the user chose. */
const DEFAULT_NAMES: Array<[vi: string, en: string]> = [
  ["Dự án đầu tiên", "First project"],
  ["Dự án đã nhập", "Imported .esproj"],
  ["Phiên dựng phim mới", "New film session"],
  ["Phiên khởi tạo mới", "New session"],
  ["Timeline đã nhập", "Imported timeline"],
  ["Cảnh mới", "New scene"],
  ["Tách cảnh", "Scenes"],
  ["Lời thoại", "Dialogue"],
  ["Giọng đọc", "Voiceover"],
  ["Kịch bản phim", "Film script"],
  ["Tóm tắt phim noir", "Noir Suspense Recap"],
  ["Tiểu luận điện ảnh", "Cinematic Essay"],
  ["Phim tài liệu điều tra", "Investigative Documentary"],
  ["Video ngắn giữ chân người xem", "High-Retention Short"],
];

/** A default name in the interface language. Any other name comes back unchanged. */
export function localName(name: string): string {
  const pair = DEFAULT_NAMES.find((names) => names.includes(name));
  if (pair) return t(...pair);
  const number = /^(?:Studio Project|Project|Dự án) (\d+)$/.exec(name)?.[1];
  return number ? t(`Dự án ${number}`, `Project ${number}`) : name;
}

/** Saved projects keep their text, so it has to follow when the interface language changes. */
export function localizeProject(project: StudioProject): StudioProject {
  return {
    ...project,
    name: localName(project.name),
    chats: project.chats.map((chat) => ({
      ...chat,
      title: chat.renamed ? chat.title : localName(chat.title),
      scenes: chat.scenes.map((scene) => ({ ...scene, summary: localName(scene.summary) })),
      messages: chat.messages.map((m) =>
        m.artifactCard
          ? {
              ...m,
              artifactCard: {
                ...m.artifactCard,
                title: localName(m.artifactCard.title),
                subtitle: m.artifactCard.subtitle
                  .replace(/^(\d+) (?:cảnh|scenes)/, (_, n) => t(`${n} cảnh`, `${n} scenes`))
                  .replace(/^(\d+) (?:câu|lines)/, (_, n) => t(`${n} câu`, `${n} lines`)),
              },
            }
          : m,
      ),
    })),
  };
}

const VOICE_WORDS: Array<[vi: string, en: string]> = [
  ["Tiếng Việt", "Vietnamese"],
  ["Hà Nội", "Hanoi"],
  ["Sài Gòn", "Saigon"],
  ["Nam", "Male"],
  ["Nữ", "Female"],
  ["Kể chuyện", "Storytelling"],
  ["Tiếng Anh · Điện ảnh", "Cinematic EN"],
];

/** "Edge-TTS — Nam Minh (Tiếng Việt · Nam)": only the part in brackets is a description. */
export function voiceLabel(name: string): string {
  return name.replace(/\((.+)\)$/, (_, about: string) => {
    const words = (VOICE_WORDS.some((pair) => pair.includes(about)) ? [about] : about.split(" · ")).map((word) => {
      const pair = VOICE_WORDS.find((names) => names.includes(word));
      return pair ? t(...pair) : word;
    });
    return `(${words.join(" · ")})`;
  });
}

/** The chat to show when a project opens. */
export function firstChat(project: StudioProject): ProjectChat {
  return project.chats.find((c) => !c.archived) ?? project.chats[0];
}

/** Changes one chat, wherever it is. */
export function patchChat(projects: StudioProject[], chatId: string, update: (chat: ProjectChat) => ProjectChat): StudioProject[] {
  return projects.map((p) =>
    p.chats.some((c) => c.id === chatId) ? { ...p, chats: p.chats.map((c) => (c.id === chatId ? update(c) : c)) } : p,
  );
}

/** Takes a chat out of its project, and puts it at the top of another one if given. */
export function takeChat(projects: StudioProject[], chatId: string, toProjectId?: string): StudioProject[] {
  const chat = projects.flatMap((p) => p.chats).find((c) => c.id === chatId);
  if (!chat) return projects;
  return projects.map((p) => {
    const rest = p.chats.filter((c) => c.id !== chatId);
    if (p.id === toProjectId) return { ...p, chats: [chat, ...rest] };
    return rest.length === p.chats.length ? p : { ...p, chats: rest };
  });
}

/** Every project keeps a chat to show, so one that lost its last gets a blank one. */
export function withOpenChat(projects: StudioProject[], blank: (project: StudioProject) => ProjectChat): StudioProject[] {
  return projects.map((p) => (p.chats.some((c) => !c.archived) ? p : { ...p, chats: [blank(p), ...p.chats] }));
}

/** When a chat was last written in, or made if it is empty. Ids hold the time, in decimal or base 36. */
export function chatTime(chat: ProjectChat): number | null {
  const id = chat.messages.at(-1)?.id ?? chat.id;
  const decimal = /_(\d{13})(?:_|$)/.exec(id)?.[1];
  const short = /_([0-9a-z]{8})(?:_|$)/.exec(id)?.[1];
  return decimal ? Number(decimal) : short ? parseInt(short, 36) : null;
}

/** "2 ngày trước" / "2d ago"; a date once it is more than 30 days. */
export function timeAgo(time: number, now: number): string {
  const minutes = Math.floor((now - time) / 60_000);
  if (minutes < 1) return t("Vừa xong", "Just now");
  if (minutes < 60) return t(`${minutes} phút trước`, `${minutes}m ago`);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t(`${hours} giờ trước`, `${hours}h ago`);
  const days = Math.floor(hours / 24);
  if (days <= 30) return t(`${days} ngày trước`, `${days}d ago`);
  return new Date(time).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" });
}

/** "gemini-3.5-flash-lite" as people write it: "Gemini 3.5 Flash Lite". */
export function modelLabel(id: string): string {
  return id
    .split("-")
    .map((part) => (part === "gpt" ? "GPT" : part === "deepseek" ? "DeepSeek" : part.charAt(0).toUpperCase() + part.slice(1)))
    .join(" ");
}
