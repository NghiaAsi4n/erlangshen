/** Choices that belong to this computer. They are kept in localStorage and never sent anywhere as a whole. */
export interface Prefs {
  theme: "system" | "light" | "dark";
  font: "sans" | "serif" | "system";
  width: "narrow" | "wide";
  motion: "system" | "reduce";
  scrollOnSend: boolean;
  /** Name used in the greeting instead of the account's. */
  callName: string;
  greetByName: boolean;
  /** Added to every request for a script. */
  instructions: string;
  sound: boolean;
  flash: boolean;
  /** 0 turns break reminders off. */
  breakMinutes: number;
  /** 0 is Sunday, as in Date.getDay(). */
  quietDays: number[];
  quietFrom: string;
  quietTo: string;
}

export const DEFAULT_PREFS: Prefs = {
  theme: "light",
  font: "sans",
  width: "narrow",
  motion: "system",
  scrollOnSend: true,
  callName: "",
  greetByName: true,
  instructions: "",
  sound: false,
  flash: false,
  breakMinutes: 0,
  quietDays: [],
  quietFrom: "22:00",
  quietTo: "07:00",
};

export const PREFS_STORAGE_KEY = "erlangshen_desktop_prefs";
export const MAX_INSTRUCTIONS = 2000;

/** Saved choices over the defaults. Anything of the wrong kind is ignored. */
export function parsePrefs(raw: string | null): Prefs {
  let saved: Record<string, unknown> = {};
  try {
    saved = Object(JSON.parse(raw ?? "{}"));
  } catch {
    // a damaged entry counts as none
  }
  const prefs = { ...DEFAULT_PREFS };
  for (const key of Object.keys(prefs) as Array<keyof Prefs>) {
    const value = saved[key];
    const fallback = DEFAULT_PREFS[key];
    if (typeof value !== typeof fallback || Array.isArray(value) !== Array.isArray(fallback)) continue;
    const choices = CHOICES[key];
    if (choices && !choices.includes(value as string)) continue;
    (prefs as Record<string, unknown>)[key] = value;
  }
  return prefs;
}

const CHOICES: Partial<Record<keyof Prefs, string[]>> = {
  theme: ["system", "light", "dark"],
  font: ["sans", "serif", "system"],
  width: ["narrow", "wide"],
  motion: ["system", "reduce"],
};

/** Whether `now` falls in the quiet hours. A range over midnight belongs to the day it starts on. */
export function isQuiet({ quietDays, quietFrom, quietTo }: Pick<Prefs, "quietDays" | "quietFrom" | "quietTo">, now: Date): boolean {
  const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const today = now.getDay();
  if (quietFrom <= quietTo) return quietDays.includes(today) && time >= quietFrom && time < quietTo;
  return (quietDays.includes(today) && time >= quietFrom) || (quietDays.includes((today + 6) % 7) && time < quietTo);
}

export function reducedMotion(): boolean {
  return document.documentElement.dataset.motion === "reduce" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** A short two-note chime, so no sound file is needed. */
export function chime(): void {
  const audio = new AudioContext();
  [660, 880].forEach((frequency, i) => {
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    const start = audio.currentTime + i * 0.16;
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0.12, start);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.3);
    tone.connect(volume).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.3);
  });
  window.setTimeout(() => void audio.close(), 800);
}

/** Tells the user a task has finished, if they are looking somewhere else. */
export async function announceDone({ sound, flash }: Pick<Prefs, "sound" | "flash">): Promise<void> {
  if (document.hasFocus()) return;
  if (sound) chime();
  if (!flash) return;
  try {
    const { getCurrentWindow, UserAttentionType } = await import("@tauri-apps/api/window");
    await getCurrentWindow().requestUserAttention(UserAttentionType.Informational);
  } catch {
    // a browser preview has no taskbar icon of its own
  }
}
