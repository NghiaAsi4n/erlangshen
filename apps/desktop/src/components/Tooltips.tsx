import { useEffect, useLayoutEffect, useRef, useState } from "react";

const DELAY_MS = 400;
/** Moving on to the next button soon after a tooltip closed shows that one at once. */
const WARM_MS = 300;

/**
 * Draws the tooltip of any element with `data-tip`, below it or, with `data-tip-side="top"`, above it.
 * `data-tip-keys` adds a keyboard shortcut. With `data-tip-card` it is a card to the right instead,
 * and the value is a second line. One listener serves the whole window, so a button needs only the attribute.
 */
export function Tooltips() {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let current: HTMLElement | null = null;
    let timer = 0;
    let shown = false;
    let closedAt = 0;

    function close() {
      window.clearTimeout(timer);
      if (shown) closedAt = Date.now();
      shown = false;
      setTarget(null);
    }
    function point(el: HTMLElement | null) {
      if (el === current) return;
      close();
      current = el;
      if (!el) return;
      timer = window.setTimeout(() => {
        // An open menu says more than its tooltip, and would be covered by it
        if (!el.isConnected || el.matches("[aria-expanded=true]") || el.querySelector("[aria-expanded=true]")) return;
        shown = true;
        setTarget(el);
      }, Date.now() - closedAt < WARM_MS ? 0 : DELAY_MS);
    }
    const find = (node: EventTarget | null) => (node instanceof Element ? node.closest<HTMLElement>("[data-tip]") : null);

    const onOver = (e: PointerEvent) => point(find(e.target));
    const onOut = (e: PointerEvent) => {
      if (!e.relatedTarget) point(null); // left the window
    };
    const onFocus = (e: FocusEvent) => {
      if ((e.target as Element).matches(":focus-visible")) point(find(e.target));
    };
    const onBlur = () => point(null);

    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerout", onOut);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onBlur);
    window.addEventListener("pointerdown", close, true);
    window.addEventListener("keydown", close, true);
    window.addEventListener("scroll", close, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerout", onOut);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onBlur);
      window.removeEventListener("pointerdown", close, true);
      window.removeEventListener("keydown", close, true);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  const detail = target?.dataset.tipCard;
  const isCard = detail !== undefined;

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!target || !box) return;
    const rect = target.getBoundingClientRect();
    const fit = (value: number, size: number, room: number) => Math.max(8, Math.min(value, room - size - 8));
    const below = rect.bottom + 6;
    setPosition(
      isCard
        ? { left: rect.right + 8, top: fit(rect.top + (rect.height - box.offsetHeight) / 2, box.offsetHeight, window.innerHeight) }
        : {
            left: fit(rect.left + (rect.width - box.offsetWidth) / 2, box.offsetWidth, window.innerWidth),
            top:
              target.dataset.tipSide !== "top" && below + box.offsetHeight <= window.innerHeight - 8 ? below : rect.top - 6 - box.offsetHeight,
          },
    );
  }, [target, isCard]);

  if (!target) return null;
  return (
    <div
      ref={boxRef}
      role="tooltip"
      style={position}
      className={`pointer-events-none fixed z-[60] w-max break-words ${
        isCard
          ? "max-w-[264px] min-w-[200px] rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-[14px] text-ink shadow-[0_6px_24px_rgba(0,0,0,0.12)]"
          : "max-w-[320px] rounded-md bg-[#0b0b0b] px-2 py-1 text-[13px] text-white shadow-[0_2px_8px_rgba(0,0,0,0.18)]"
      }`}
    >
      {target.dataset.tip}
      {target.dataset.tipKeys && <span className="ml-2 text-[12px] text-white/60">{target.dataset.tipKeys}</span>}
      {detail && <div className="mt-0.5 text-[13px] text-faint">{detail}</div>}
    </div>
  );
}
