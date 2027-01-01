import type { ExportResolution, PlanEntitlements } from "@erlangshen/contracts";
import type { DialogueLine, SceneItem } from "./types";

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
  if (!plan.mp4Export) return "Gói Free chưa gồm xuất MP4. Hãy nâng cấp lên gói Plus trở lên.";
  if (RESOLUTIONS.indexOf(resolution) > RESOLUTIONS.indexOf(plan.maxExportResolution)) {
    return `Gói hiện tại xuất tối đa ${plan.maxExportResolution}. Hãy chọn độ phân giải thấp hơn hoặc nâng cấp gói.`;
  }
  return null;
}

/** Compares versions such as 0.9.0 and 0.10.0 by number. */
export function isOlderVersion(version: string, minimum: string): boolean {
  const [a, b] = [version, minimum].map((v) => v.split(".").map(Number));
  const i = b.findIndex((n, k) => n !== (a[k] ?? 0));
  return i >= 0 && (a[i] ?? 0) < b[i];
}
