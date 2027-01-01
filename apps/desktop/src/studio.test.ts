import { PLAN_ENTITLEMENTS } from "@erlangshen/contracts";
import { describe, expect, it } from "vitest";
import { exportRefusal, isOlderVersion, readIntent, sceneDialogue } from "./studio";

describe("studio", () => {
  it("gives each line of dialogue to exactly one scene", () => {
    const lines = [
      { start_ms: 0, end_ms: 2000, text: "Một." },
      { start_ms: 5000, end_ms: 6500, text: "Hai." },
      { start_ms: 5800, end_ms: 9000, text: "Ba." },
    ];
    expect(sceneDialogue({ start_ms: 0, end_ms: 6000 }, lines)).toBe("Một. Hai.");
    expect(sceneDialogue({ start_ms: 6000, end_ms: 12000 }, lines)).toBe("Ba.");
    expect(sceneDialogue({ start_ms: 0, end_ms: 6000 })).toBe("");
  });

  it("reads what the user asks for", () => {
    expect(readIntent("Phân tích và tách cảnh tự động cho video nguồn")).toBe("scenes");
    expect(readIntent("Viết kịch bản cho các cảnh đã chọn")).toBe("script");
    expect(readIntent("Viết kịch bản tóm tắt 90s, giọng hài hước")).toBe("script");
    expect(readIntent("Tạo giọng đọc tiếng Việt cho kịch bản hiện tại")).toBe("voice");
    expect(readIntent("Nhận dạng lời thoại của phim")).toBe("dialogue");
    expect(readIntent("Kể lại phim này thật kịch tính")).toBe("script");
  });

  it("holds exports to the plan", () => {
    expect(exportRefusal(PLAN_ENTITLEMENTS.free, "720p")).toContain("Plus");
    expect(exportRefusal(PLAN_ENTITLEMENTS.plus, "720p")).toBeNull();
    expect(exportRefusal(PLAN_ENTITLEMENTS.plus, "1080p")).toContain("720p");
    expect(exportRefusal(PLAN_ENTITLEMENTS.ultra, "4k")).toBeNull();
  });

  it("compares versions by number", () => {
    expect(isOlderVersion("0.9.0", "0.10.0")).toBe(true);
    expect(isOlderVersion("0.10.0", "0.9.9")).toBe(false);
    expect(isOlderVersion("0.1.0", "0.1.0")).toBe(false);
  });
});
