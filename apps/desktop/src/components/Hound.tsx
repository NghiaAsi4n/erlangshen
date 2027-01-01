/** The app's mascot: Hao Tian Quan, the hound of Erlang Shen. One character is one pixel. */
const PIXELS = [
  "...............#....",
  "...............##...",
  "..............#####.",
  "##............##.###",
  "#.............######",
  "#............####...",
  "##..........####....",
  ".##############.....",
  "..#############.....",
  "..#############.....",
  "..####....#####.....",
  "..###......####.....",
  "..##.#......#.#.....",
  "..#..#......#.#.....",
  "..#..#......#.#.....",
  "..##.##.....####....",
];

const PATH = PIXELS.flatMap((row, y) =>
  Array.from(row.matchAll(/#+/g), (run) => `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`),
).join("");

export function Hound({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 16" shapeRendering="crispEdges" className={`fill-current ${className}`} aria-hidden>
      <path d={PATH} />
    </svg>
  );
}
