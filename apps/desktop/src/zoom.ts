import { useEffect, useRef, useState } from "react";

const ZOOM_STORAGE_KEY = "erlangshen_desktop_zoom_level";
const MIN_LEVEL = -8;
const MAX_LEVEL = 18;
const IS_TAURI = "window" in globalThis && "__TAURI_INTERNALS__" in window;

/** Two levels are 120 %, as in Chrome: 110, 120, 131, 144, 158, 173, 189 ... 500 %. */
export function zoomFactor(level: number): number {
  return Math.min(5, Math.max(0.5, 1.2 ** (level / 2)));
}

/** The level after a shortcut, or null when the key is not one for zooming. */
export function zoomLevelAfter(key: string, level: number): number | null {
  if (key === "+" || key === "=") return Math.min(MAX_LEVEL, level + 1);
  if (key === "-" || key === "_") return Math.max(MIN_LEVEL, level - 1);
  return key === "0" ? 0 : null;
}

function savedLevel(): number {
  const level = Number(localStorage.getItem(ZOOM_STORAGE_KEY));
  return Number.isInteger(level) ? Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, level)) : 0;
}

/**
 * Zooms the whole window with Ctrl +, Ctrl - and Ctrl 0, and remembers the level.
 * In a browser the same keys already belong to the browser, so this does nothing there.
 */
export function useZoom() {
  const level = useRef(0);
  const [current, setCurrent] = useState(0);
  /** The percentage to show for a moment after a change, or null. */
  const [percent, setPercent] = useState<number | null>(null);
  const hideTimer = useRef<number>(undefined);

  async function apply(next: number) {
    level.current = next;
    setCurrent(next);
    const { getCurrentWebview } = await import("@tauri-apps/api/webview");
    await getCurrentWebview().setZoom(zoomFactor(next));
    localStorage.setItem(ZOOM_STORAGE_KEY, String(next));
  }

  async function zoomTo(next: number) {
    await apply(next);
    if (next !== level.current) return; // another key press came in meanwhile
    setPercent(Math.round(zoomFactor(next) * 100));
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setPercent(null), 3000);
  }

  useEffect(() => {
    if (!IS_TAURI) return;
    const saved = savedLevel();
    if (saved !== 0) apply(saved).catch(console.error);
    function onKey(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const next = zoomLevelAfter(e.key, level.current);
      if (next === null) return;
      e.preventDefault();
      zoomTo(next).catch(console.error);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(hideTimer.current);
    };
  }, []);

  const setLevel = (next: number) => void zoomTo(next).catch(console.error);
  return { percent, level: current, setLevel, resetZoom: () => setLevel(0) };
}
