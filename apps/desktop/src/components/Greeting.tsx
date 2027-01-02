import { useLayoutEffect, useRef } from "react";
import weaponMark from "../assets/weapon-mark.svg";

const MAX_PX = 34;
const MIN_PX = 24;

/** The line above the composer. A long one gets smaller type to stay on one line, and wraps only below MIN_PX. */
export function Greeting({ text }: { text: string }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);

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
  }, [text]);

  return (
    <h1 ref={headingRef} className="col-start-2 flex items-center gap-3 pb-6 font-serif text-[34px] leading-tight tracking-[-0.02em]">
      <img src={weaponMark} alt="" className="h-14 shrink-0" />
      <span ref={textRef} className="text-balance">{text}</span>
    </h1>
  );
}
