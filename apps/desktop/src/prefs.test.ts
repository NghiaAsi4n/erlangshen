import { describe, expect, it } from "vitest";
import { DEFAULT_PREFS, isQuiet, parsePrefs } from "./prefs";

describe("prefs", () => {
  it("keeps good saved values and drops the rest", () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("{broken")).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("null")).toEqual(DEFAULT_PREFS);
    const saved = { theme: "dark", font: "comic", scrollOnSend: "no", quietDays: {}, breakMinutes: 30, extra: 1 };
    expect(parsePrefs(JSON.stringify(saved))).toEqual({ ...DEFAULT_PREFS, theme: "dark", breakMinutes: 30 });
  });

  it("knows quiet hours that run over midnight", () => {
    // 2 January 2027 is a Saturday
    const friday = { quietDays: [5], quietFrom: "22:00", quietTo: "07:00" };
    expect(isQuiet(friday, new Date(2027, 0, 1, 23, 0))).toBe(true);
    expect(isQuiet(friday, new Date(2027, 0, 2, 6, 59))).toBe(true);
    expect(isQuiet(friday, new Date(2027, 0, 2, 7, 0))).toBe(false);
    expect(isQuiet(friday, new Date(2027, 0, 2, 23, 0))).toBe(false);
    expect(isQuiet(friday, new Date(2027, 0, 1, 6, 0))).toBe(false);
    const noon = { quietDays: [6], quietFrom: "12:00", quietTo: "13:00" };
    expect(isQuiet(noon, new Date(2027, 0, 2, 12, 30))).toBe(true);
    expect(isQuiet(noon, new Date(2027, 0, 2, 13, 0))).toBe(false);
  });
});
