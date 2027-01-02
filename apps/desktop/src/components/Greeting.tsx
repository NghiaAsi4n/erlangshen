import { useLayoutEffect, useRef } from "react";
import { t } from "../i18n";
import { PixelMark, type Mark } from "./PixelMark";

const MAX_PX = 34;
const MIN_PX = 24;

/** The line above the composer, after a mark that opens the settings where it can be changed. A long one gets smaller type to stay on one line, and wraps only below MIN_PX. */
export function Greeting({ text, mark, onChangeMark }: { text: string; mark: Mark; onChangeMark: () => void }) {
  const headingRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const heading = headingRef.current!;
    const fit = () => {
      for (let size = MAX_PX; size >= MIN_PX; size--) {
        heading.style.fontSize = `${size}px`;
        if (textRef.current!.offsetHeight < size * 2) break;
      }
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(heading.parentElement!);
    document.fonts.addEventListener("loadingdone", fit); // the serif font is wider or narrower than its stand-in
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", fit);
    };
  }, [text, mark]);

  return (
    <div ref={headingRef} className="col-start-2 flex items-center gap-3 pb-6 font-serif text-[34px] leading-tight tracking-[-0.02em]">
      <button type="button" data-tip={t("Đổi hình chào", "Change the mark")} aria-label={t("Đổi hình chào", "Change the mark")} onClick={onChangeMark} className="shrink-0 rounded-lg">
        <PixelMark mark={mark} />
      </button>
      <h1 ref={textRef} className="text-balance">{text}</h1>
    </div>
  );
}
