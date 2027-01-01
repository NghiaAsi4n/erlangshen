import { useEffect, useRef, useState } from "react";
import sprite from "../assets/hound.png";
import { artPixel } from "../pixelArt";

const FRAME = { width: 50, height: 46, count: 12 };
const SPEED_PX_PER_SEC = 40;

/**
 * The app's mascot: Hao Tian Quan, the hound of Erlang Shen. It rests, then trots to another spot
 * along the bottom of its grid cell, and on past the right end of the composer where the window has room,
 * because a long greeting leaves almost none beside it. The sprite has two rows of frames: resting, then running.
 */
export function Hound() {
  const trackRef = useRef<HTMLDivElement>(null);
  const [pixel, setPixel] = useState(artPixel);
  // `at` is a share of the track, so the hound stays inside it when the window is resized
  const [pose, setPose] = useState({ at: 1, seconds: 0, facingLeft: true, running: false });
  const width = FRAME.width * pixel;
  const height = FRAME.height * pixel;

  // The display scale changes when the window moves to another screen
  useEffect(() => {
    const update = () => setPixel(artPixel());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let at = 1;
    let timer = window.setTimeout(run, 1000);

    function run() {
      const room = (trackRef.current?.clientWidth ?? 0) - width;
      if (room < 16) return rest();
      const goLeft = at > 0.5;
      const to = goLeft ? Math.random() * 0.15 : 1 - Math.random() * 0.15;
      const seconds = (Math.abs(to - at) * room) / SPEED_PX_PER_SEC;
      at = to;
      setPose({ at, seconds, facingLeft: goLeft, running: true });
      timer = window.setTimeout(rest, seconds * 1000);
    }

    function rest() {
      setPose((p) => ({ ...p, running: false }));
      timer = window.setTimeout(run, 1200 + Math.random() * 2300);
    }

    return () => window.clearTimeout(timer);
  }, [width]);

  return (
    <div
      ref={trackRef}
      aria-hidden
      className="pointer-events-none relative col-start-3 ml-3 self-end"
      style={{ height, marginRight: "calc(-1 * clamp(0px, 50cqw - 340px, 150px))" }}
    >
      <div
        className={`hound absolute bottom-0 ${pose.running ? "hound-running" : ""}`}
        style={{
          width,
          height,
          left: `calc((100% - ${width}px) * ${pose.at})`,
          transition: pose.running ? `left ${pose.seconds}s linear` : undefined,
          transform: pose.facingLeft ? "scaleX(-1)" : undefined,
          backgroundImage: `url(${sprite})`,
          backgroundSize: `${width * FRAME.count}px ${height * 2}px`,
        }}
      />
    </div>
  );
}
