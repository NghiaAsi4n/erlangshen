import { STORAGE_KEYS, type LangCode } from "@erlangshen/contracts";

const storage = typeof localStorage === "undefined" ? null : localStorage; // tests run without a browser
let current: LangCode = storage?.getItem(STORAGE_KEYS.LANG) === "en" ? "en" : "vi";

export const getLang = (): LangCode => current;
export const locale = (): string => (current === "vi" ? "vi-VN" : "en-US");

/** Text in the interface language. App renders everything again when the language changes. */
export const t = (vi: string, en: string): string => (current === "vi" ? vi : en);

export function setLang(next: LangCode): void {
  current = next;
  storage?.setItem(STORAGE_KEYS.LANG, next);
}
