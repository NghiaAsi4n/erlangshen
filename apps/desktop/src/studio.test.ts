import { PLAN_ENTITLEMENTS } from "@erlangshen/contracts";
import { afterEach, describe, expect, it } from "vitest";
import { savedMark } from "./components/PixelMark";
import { sidebarWidth } from "./components/SidebarResizer";
import { pickGreeting } from "./greeting";
import { retranslate, setLang, t } from "./i18n";
import { chatTime, exportRefusal, isOlderVersion, localizeProject, modelLabel, narrationByScene, quotaUsage, readIntent, sceneDialogue, takeChat, timeAgo, voiceLabel, withOpenChat, withUniqueIds } from "./studio";
import { zoomFactor, zoomLevelAfter } from "./zoom";
import type { StudioProject } from "./types";

describe("studio", () => {
  afterEach(() => setLang("vi"));

  it("tells how long ago a chat was last written in", () => {
    const chat = (id: string, lastMessage?: string) => ({
      id, title: "", updatedAt: "", videoPath: "", scenes: [], scriptText: "",
      messages: lastMessage ? [{ id: lastMessage, role: "user" as const, content: "", timestamp: "" }] : [],
    });
    const now = Date.parse("2027-01-02T12:00:00Z");
    expect(chatTime(chat(`chat_${now}`))).toBe(now);
    expect(chatTime(chat(`chat_${now}_prj_01`))).toBe(now);
    expect(chatTime(chat(`chat_imp_${now.toString(36)}`))).toBe(now);
    expect(chatTime(chat("chat_01"))).toBeNull();
    expect(chatTime(chat("chat_01", `m_a_${now}`))).toBe(now);

    const ago = (minutes: number) => timeAgo(now - minutes * 60_000, now);
    expect([ago(0), ago(5), ago(125), ago(2 * 1440)]).toEqual(["Vừa xong", "5 phút trước", "2 giờ trước", "2 ngày trước"]);
    setLang("en");
    expect([ago(5), ago(125), ago(2 * 1440)]).toEqual(["5m ago", "2h ago", "2d ago"]);
    expect(ago(40 * 1440)).toBe("Nov 23, 2026");
  });

  it("gives each selected scene its own paragraph of the script", () => {
    const scene = (index: number, selected = true) => ({ index, start_ms: 0, end_ms: 1000, summary: "", selected });
    const scenes = [scene(4), scene(2, false), scene(1)];
    expect(narrationByScene("Mở đầu.\nVẫn mở đầu.\n \n\nKết.\n", scenes)?.map((p) => [p.scene.index, p.text])).toEqual([
      [4, "Mở đầu.\nVẫn mở đầu."],
      [1, "Kết."],
    ]);
    // Nothing tells which scene a paragraph is about
    expect(narrationByScene("Một đoạn duy nhất.", scenes)).toBeNull();
    expect(narrationByScene("", [])).toBeNull();
  });

  it("writes model ids the way people do", () => {
    expect(["gemini-3.5-flash-lite", "gpt-4o-mini", "deepseek-v4-pro"].map(modelLabel)).toEqual(["Gemini 3.5 Flash Lite", "GPT 4o Mini", "DeepSeek V4 Pro"]);
  });

  it("falls back to the default greeting mark when the saved one is unknown", () => {
    expect(savedMark("flame")).toBe("flame");
    expect([savedMark(null), savedMark("toString"), savedMark("")]).toEqual(["cloud", "cloud", "cloud"]);
  });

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
    // What the quick commands send in English
    expect(readIntent("Detect the scenes of the source video")).toBe("scenes");
    expect(readIntent("Recognise the dialogue of the film")).toBe("dialogue");
    expect(readIntent("Write a 90s recap script in a cinematic style")).toBe("script");
    expect(readIntent("Create a voiceover for the current script")).toBe("voice");
  });

  it("shows how much of the month's credits is used and when they return", () => {
    expect(quotaUsage({ remaining: 88, limit: 100 }, new Date(2027, 0, 2))).toEqual({ percent: 12, resets: "1/2" });
    expect(quotaUsage({ remaining: 0, limit: 0 }, new Date(2027, 0, 2)).percent).toBe(100);
    setLang("en");
    expect(quotaUsage({ remaining: 50, limit: 50 }, new Date(2026, 11, 31))).toEqual({ percent: 0, resets: "Jan 1" });
    expect(exportRefusal(PLAN_ENTITLEMENTS.free, "720p")).toContain("Upgrade to Plus");
  });

  it("moves saved default names to the new language and keeps the user's own", () => {
    const card = { id: "m", role: "assistant" as const, content: "", timestamp: "", artifactCard: { title: "Tách cảnh", subtitle: "12 cảnh", tab: "scenes" as const } };
    const project = (name: string, title: string) => ({
      id: "p", name, serverLabel: "", online: true,
      chats: [{ id: "c", title, updatedAt: "", videoPath: "", messages: [card], scenes: [], scriptText: "" }],
    });
    setLang("en");
    const english = localizeProject(project("Dự án đầu tiên", "Phiên dựng phim mới"));
    expect([english.name, english.chats[0].title]).toEqual(["First project", "New film session"]);
    expect(english.chats[0].messages[0].artifactCard).toMatchObject({ title: "Scenes", subtitle: "12 scenes" });
    expect(localizeProject(project("Phim cưới Hoài", "Dựng phim Tết")).name).toBe("Phim cưới Hoài");
    setLang("vi");
    expect(localizeProject(english)).toEqual(project("Dự án đầu tiên", "Phiên dựng phim mới"));
    expect(localizeProject(project("Studio Project 2", "")).name).toBe("Dự án 2");
  });

  it("translates a status that is still on screen", () => {
    const status = t("Đang tách cảnh...", "Detecting scenes...");
    const failed = `${t("Không thể tách cảnh", "Could not detect scenes")} (HTTP 500)`;
    setLang("en");
    expect(retranslate(status)).toBe("Detecting scenes...");
    expect(retranslate(failed)).toBe("Could not detect scenes (HTTP 500)");
    expect(retranslate("ffmpeg exited with code 1")).toBe("ffmpeg exited with code 1");
  });

  it("translates what a voice is, not who it is", () => {
    setLang("en");
    expect(voiceLabel("Edge-TTS — Nam Minh (Tiếng Việt · Nam)")).toBe("Edge-TTS — Nam Minh (Vietnamese · Male)");
    setLang("vi");
    expect(voiceLabel("Edge-TTS — Christopher (Cinematic EN)")).toBe("Edge-TTS — Christopher (Tiếng Anh · Điện ảnh)");
  });

  it("has an English greeting for every day, hour and weather", () => {
    const south = [false, true];
    for (let day = 0; day < 730; day++) {
      const now = new Date(2027, 0, 1 + day, day % 24);
      const line = pickGreeting({ now, name: "Nghia", south: south[day % 2], weather: day % 3 ? "rain" : undefined, lang: "en" });
      expect(line).toMatch(/^Nghia, \S.+[!?]$/);
      expect(line.replace("Tết", "")).toMatch(/^[\x20-\x7e]+$/);
    }
  });

  it("holds exports to the plan", () => {
    expect(exportRefusal(PLAN_ENTITLEMENTS.free, "720p")).toContain("Plus");
    expect(exportRefusal(PLAN_ENTITLEMENTS.plus, "720p")).toBeNull();
    expect(exportRefusal(PLAN_ENTITLEMENTS.plus, "1080p")).toContain("720p");
    expect(exportRefusal(PLAN_ENTITLEMENTS.ultra, "4k")).toBeNull();
  });

  it("separates projects that were saved with the same id", () => {
    const project = (id: string) => ({ id, name: id, chats: [] }) as unknown as StudioProject;
    const ids = withUniqueIds([project("a"), project("a"), project("b")]).map((p) => p.id);
    expect(ids).toEqual(["a", "a_1", "b"]);
  });

  it("moves and removes chats without leaving a project empty", () => {
    const chat = (id: string, archived = false) => ({ id, title: id, updatedAt: "", videoPath: "", messages: [], scenes: [], scriptText: "", archived });
    const project = (id: string, ...chats: ReturnType<typeof chat>[]) => ({ id, name: id, serverLabel: "", online: true, chats });
    const ids = (projects: StudioProject[]) => projects.map((p) => p.chats.map((c) => c.id));
    const fill = (projects: StudioProject[]) => ids(withOpenChat(projects, () => chat("blank")));
    const start = [project("p1", chat("a")), project("p2", chat("b"), chat("old", true))];

    expect(ids(takeChat(start, "a", "p2"))).toEqual([[], ["a", "b", "old"]]);
    expect(fill(takeChat(start, "a", "p2"))).toEqual([["blank"], ["a", "b", "old"]]);
    expect(fill(takeChat(start, "b"))).toEqual([["a"], ["blank", "old"]]); // an archived chat is not one to open
    expect(fill(start)).toEqual(ids(start));
  });

  it("keeps a title the user typed when the language changes", () => {
    const chat = { id: "c", title: "Phiên dựng phim mới", renamed: true, updatedAt: "", videoPath: "", messages: [], scenes: [], scriptText: "" };
    setLang("en");
    expect(localizeProject({ id: "p", name: "", serverLabel: "", online: true, chats: [chat] }).chats[0].title).toBe("Phiên dựng phim mới");
  });

  it("zooms in the same steps as Claude, from 50 to 500 %", () => {
    const steps = [100];
    for (let level = 0, next; (next = zoomLevelAfter("+", level)!) !== level; level = next) steps.push(Math.round(zoomFactor(next) * 100));
    expect(steps.slice(0, 9)).toEqual([100, 110, 120, 131, 144, 158, 173, 189, 207]);
    expect(steps.at(-1)).toBe(500);
    expect(Math.round(zoomFactor(zoomLevelAfter("-", 0)!) * 100)).toBe(91);
    expect(zoomFactor(zoomLevelAfter("-", -8)!)).toBe(0.5);
    expect(zoomLevelAfter("0", 7)).toBe(0);
    expect(zoomLevelAfter("n", 7)).toBeNull();
  });

  it("keeps the sidebar width within limits", () => {
    expect([null, "abc", "300", 10, 9999].map(sidebarWidth)).toEqual([248, 248, 300, 220, 340]);
  });

  it("compares versions by number", () => {
    expect(isOlderVersion("0.9.0", "0.10.0")).toBe(true);
    expect(isOlderVersion("0.10.0", "0.9.9")).toBe(false);
    expect(isOlderVersion("0.1.0", "0.1.0")).toBe(false);
  });
});
