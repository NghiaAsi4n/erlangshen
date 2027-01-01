import { useEffect, useRef, useState } from "react";
import sprite from "../assets/hound.png";

const WIDTH = 67;
const SPEED_PX_PER_SEC = 48;

/**
 * The app's mascot: Hao Tian Quan, the hound of Erlang Shen. It rests, then trots to another spot
 * along the bottom edge of its parent. The sprite has 12 frames of 50 x 46 pixels per row: resting, then running.
 */
export function Hound() {
  const trackRef = useRef<HTMLDivElement>(null);
  // `at` is a share of the track, so the hound stays inside it when the window is resized
  const [pose, setPose] = useState({ at: 0.95, seconds: 0, facingLeft: true, running: false });

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let at = 0.95;
    let timer = window.setTimeout(run, 2000);

    function run() {
      const track = (trackRef.current?.clientWidth ?? 0) - WIDTH;
      const step = 0.25 + Math.random() * 0.45;
      const goLeft = at - step < 0 ? false : at + step > 1 ? true : Math.random() < 0.5;
      const to = Math.min(1, Math.max(0, goLeft ? at - step : at + step));
      const seconds = (Math.abs(to - at) * track) / SPEED_PX_PER_SEC;
      at = to;
      setPose({ at, seconds, facingLeft: goLeft, running: true });
      timer = window.setTimeout(rest, seconds * 1000);
    }

    function rest() {
      setPose((p) => ({ ...p, running: false }));
      timer = window.setTimeout(run, 3000 + Math.random() * 5000);
    }

    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div ref={trackRef} aria-hidden className="pointer-events-none absolute inset-x-3 bottom-full h-[61px]">
      <div
        className={`hound absolute bottom-0 h-full ${pose.running ? "hound-running" : ""}`}
        style={{
          width: WIDTH,
          left: `calc((100% - ${WIDTH}px) * ${pose.at})`,
          transition: pose.running ? `left ${pose.seconds}s linear` : undefined,
          transform: pose.facingLeft ? "scaleX(-1)" : undefined,
          backgroundImage: `url(${sprite})`,
        }}
      />
    </div>
  );
}
