import { STORAGE_KEYS, type LangCode } from "@erlangshen/contracts";

const storage = typeof localStorage === "undefined" ? null : localStorage; // tests run without a browser
let current: LangCode = storage?.getItem(STORAGE_KEYS.LANG) === "en" ? "en" : "vi";

export const getLang = (): LangCode => current;
export const locale = (): string => (current === "vi" ? "vi-VN" : "en-US");

const pairs = new Map<string, [vi: string, en: string]>();

/** Text in the interface language. App renders everything again when the language changes. */
export function t(vi: string, en: string): string {
  const text = current === "vi" ? vi : en;
  pairs.set(text, [vi, en]);
  return text;
}

/** Puts a message that t() made earlier, such as a status still on screen, into the current language. */
export function retranslate(text: string): string {
  const [, message, http = ""] = /^(.*?)( \(HTTP \d+\))?$/s.exec(text)!;
  const pair = pairs.get(text) ?? pairs.get(message);
  if (!pair) return text;
  return t(...pair) + (pairs.has(text) ? "" : http);
}

export function setLang(next: LangCode): void {
  current = next;
  storage?.setItem(STORAGE_KEYS.LANG, next);
}
