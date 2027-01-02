import type { ExportResolution, PlanEntitlements } from "@erlangshen/contracts";
import { t } from "./i18n";
import type { DialogueLine, SceneItem, StudioProject } from "./types";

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
    const id = seen.has(project.id) ? `${project.id}_${index}` : project.id;
    seen.add(id);
    return id === project.id ? project : { ...project, id };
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
