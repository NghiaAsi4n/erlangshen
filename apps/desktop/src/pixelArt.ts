import type { DropKind, HangKind } from "./scene";

/**
 * CSS size of one art pixel. It covers a whole number of screen pixels at any display scale;
 * otherwise some art pixels would come out wider than others and sprite frames would drift.
 */
export function artPixel(): number {
  const dpr = window.devicePixelRatio || 1;
  return Math.max(1, Math.round(1.34 * dpr)) / dpr;
}

export type Ctx = CanvasRenderingContext2D;

export function dot(ctx: Ctx, x: number, y: number, color: string, w = 1, h = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

function sheet(width: number, height: number, draw: (ctx: Ctx) => void): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  return canvas;
}

/** Draws rows of characters, one per pixel. Characters missing from the palette are transparent. */
function stamp(ctx: Ctx, rows: string[], palette: Record<string, string>, x = 0, y = 0) {
  rows.forEach((row, j) => [...row].forEach((c, i) => palette[c] && dot(ctx, x + i, y + j, palette[c])));
}

function sprite(rows: string[], palette: Record<string, string>) {
  return sheet(rows[0].length, rows.length, (ctx) => stamp(ctx, rows, palette));
}

/** Same numbers on every run, so the drawings never change shape. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function disc(ctx: Ctx, cx: number, cy: number, r: number, color: string) {
  for (let y = -r; y <= r; y++) {
    const half = Math.floor(Math.sqrt(r * r + r * 0.8 - y * y));
    dot(ctx, cx - half, cy + y, color, half * 2 + 1);
  }
}

const BLOSSOM = [".pp.pp.", "ppp.ppp", "pppsppp", ".psysp.", "ppsyspp", "pppsppp", ".p...p."];
const SMALL_BLOSSOM = [".p.p.", "ppspp", ".sys.", "ppspp", ".p.p."];
const BUD = [".p.", "pps", ".s."];

/** A branch growing from the top-left corner, with blossoms in the given petal, shade and heart colours. */
export function branch([petal, shade, heart]: string[], seed: number): HTMLCanvasElement {
  const width = 210;
  const height = 130;
  return sheet(width, height, (ctx) => {
    const random = seeded(seed);
    const flowers: [number, number, number][] = [];
    const grow = (x: number, y: number, angle: number, length: number, thick: number) => {
      const bend = (random() - 0.5) * 0.012;
      const ragged = random() * 55 * (thick < 5 ? 1 : 0);
      for (let i = 0; i < length; i++) {
        angle += bend + (random() - 0.5) * 0.16;
        // Stop along a ragged slope, well before the edge of the sheet would cut the drawing off
        if (y < -4 || y > height - 12 || x > width - 12 - Math.abs(y - 30) * 0.7 - ragged) break;
        x += Math.cos(angle);
        y += Math.sin(angle);
        const t = Math.max(1, Math.round(thick * (1 - i / length)));
        dot(ctx, x, y, "#6b4a3a", t, t);
        if (t > 1) dot(ctx, x, y, "#94705a");
        if (t > 2) dot(ctx, x, y + t - 1, "#4b3229", t);
        if (i > 12 && i % 15 === 7 && length > 26) {
          const side = random() < 0.5 ? -1 : 1;
          grow(x, y, angle + side * (0.5 + random() * 0.5), length * (0.28 + random() * 0.25), t * 0.7);
        }
        if (length <= 60 ? i % 9 === 5 : i % 23 === 20) flowers.push([x, y, random()]);
      }
      if (x > 8) flowers.push([x, y, random() * 0.7]);
    };
    grow(-2, 14, 0.14, 185, 6);
    grow(-2, 34, 0.62, 95, 4);

    const palette = { p: petal, s: shade, y: heart };
    for (const [x, y, size] of flowers) {
      const rows = size < 0.38 ? BLOSSOM : size < 0.75 ? SMALL_BLOSSOM : BUD;
      const jitter = () => (random() - 0.5) * 7;
      stamp(ctx, rows, palette, Math.round(x + jitter() - rows[0].length / 2), Math.round(y + jitter() - rows.length / 2));
    }
  });
}

const LANTERN = [
  ".....ggggg.....",
  "....gGGGGGg....",
  "...rrrrrrrrr...",
  "..rhrrsrsrrrs..",
  ".rhrrrsrsrrrrs.",
  ".hhrrsrrrsrrrs.",
  "rhrrrsrrrsrrrss",
  "rhrrrsyyysrrrss",
  "rhrrrsyyysrrrss",
  "rhrrrsyyysrrrss",
  "rrrrrsrrrsrrrss",
  ".rrrrsrrrsrrrs.",
  ".rrrrrsrsrrrss.",
  "..rrrrsrsrrss..",
  "...rrrrrrrss...",
  "....gGGGGGg....",
  ".....ggggg.....",
  ".......g.......",
  "......ggg......",
  "......rsr......",
  "......rsr......",
  "......rsr......",
  "......r.r......",
  "........r......",
];

const STAR = [
  "........y........",
  "........y........",
  ".......yry.......",
  ".......yry.......",
  "......yrrry......",
  "yyyyyyyrrryyyyyyy",
  ".yrrrryrrryrrrry.",
  "..yyrryrwryrryy..",
  "....yyrwwwryy....",
  "....yrywwwyry....",
  "...yrryyryyrry...",
  "...yrryyryyrry...",
  "..yrryy.y.yyrry..",
  "..yryy.....yyry..",
  ".yyy.........yyy.",
  "........g........",
  ".......g.g.......",
];

/** One thing that hangs on a string and swings. */
export function hanging(kind: HangKind): HTMLCanvasElement | undefined {
  if (kind === "lantern")
    return sprite(LANTERN, { g: "#d99a2b", G: "#fbd978", r: "#dc3d2c", s: "#a82a20", h: "#f58a74", y: "#ffe9a3" });
  if (kind === "star") return sprite(STAR, { y: "#e9a520", r: "#e2452f", w: "#ffe9a3", g: "#d99a2b" });
  return undefined;
}

export function skyBody(kind: "sun" | "moon"): HTMLCanvasElement {
  return sheet(64, 64, (ctx) => {
    if (kind === "moon") {
      disc(ctx, 32, 32, 28, "#fdf3cf");
      disc(ctx, 32, 32, 24, "#fbe7a4");
      disc(ctx, 30, 30, 21, "#fdf0c0");
      for (const [x, y, r] of [[22, 24, 4], [38, 38, 5], [40, 20, 2], [24, 42, 2]]) disc(ctx, x, y, r, "#f3d98a");
    } else {
      disc(ctx, 32, 32, 26, "#fff4d1");
      disc(ctx, 32, 32, 21, "#ffe6a0");
      disc(ctx, 32, 32, 16, "#fdd05f");
      disc(ctx, 29, 29, 10, "#ffe08a");
    }
  });
}

export function cloud(wide: boolean): HTMLCanvasElement {
  const w = wide ? 78 : 52;
  return sheet(w, 26, (ctx) => {
    const puffs = wide ? [[14, 17, 7], [30, 12, 11], [48, 15, 9], [63, 18, 6]] : [[11, 17, 6], [25, 13, 10], [40, 17, 6]];
    for (const [x, y, r] of puffs) disc(ctx, x, y, r + 1, "#c5d4e8");
    for (const [x, y, r] of puffs) disc(ctx, x, y, r, "#e9f0f9");
    for (const [x, y, r] of puffs) disc(ctx, x - 1, y - 2, Math.max(2, r - 4), "#ffffff");
    ctx.clearRect(0, 23, w, 3);
    dot(ctx, 6, 22, "#c5d4e8", w - 12);
  });
}

const BUTTERFLY = [
  ["pp...pp", "pyp.pyp", "ppsksPp", ".ppkpp.", ".pp.pp."],
  ["..p.p..", "..pkp..", "..sks..", "..pkp..", "...p..."],
];
const BAT = [
  ["k.........k", "kk..k.k..kk", "kkkkkkkkkkk", ".kk.kkk.kk.", ".....k....."],
  ["....k.k....", "..kkkkkkk..", ".kkkkkkkkk.", "kk..kkk..kk", "k....k....k"],
];

/** The two wing positions of a flying animal. */
export function flyer(kind: "butterfly" | "bat", color: string): HTMLCanvasElement[] {
  const rows = kind === "bat" ? BAT : BUTTERFLY;
  const palette: Record<string, string> = kind === "bat" ? { k: "#4a4260" } : { p: color, P: color, y: "#fff1b0", s: "#c26a4a", k: "#4b3229" };
  return rows.map((r) => sprite(r, palette));
}

const DROPS: Record<DropKind, { rows: string[]; palette: Record<string, string>; flips: boolean }> = {
  luckyMoney: {
    rows: [
      "ddddddddddd",
      "drrrrrrrrrd",
      "dyrrrrrrryd",
      "dryrrrrryrd",
      "drryyyyyrrd",
      "drrryYyrrrd",
      "drryYdYyrrd",
      "drryddYyrrd",
      "drryYdYyrrd",
      "drrryYyrrrd",
      "drrrryrrrrd",
      "drrrrrrrrrd",
      "drryyyyyrrd",
      "drrrrrrrrrd",
      "ddddddddddd",
    ],
    palette: { d: "#a82a20", r: "#dc3d2c", y: "#e9a520", Y: "#fbd978" },
    flips: false,
  },
  coin: {
    rows: ["..ggggg..", ".gyyyyyg.", "gyYggggyg", "gyYg.ggyg", "gyg...gyg", "gygg.ggyg", "gyyggggyg", ".gyyyyyg.", "..ggggg.."],
    palette: { g: "#c98a1e", y: "#f7c63f", Y: "#fff1b0" },
    flips: true,
  },
  ingot: {
    rows: ["....yYYy....", "...yYYYyy...", "g..yyyyyy..g", "ygggggggggyg", "yyyyyyyyyyyg", ".yYYyyyyyyg.", "..yyyyyyyg..", "...gggggg..."],
    palette: { g: "#c98a1e", y: "#f7c63f", Y: "#fff1b0" },
    flips: false,
  },
  gift: {
    rows: ["..yy...yy..", "..y.y.y.y..", "...yyyyy...", "rrrrryrrrrr", "rhrrryrrrrd", "ddddgygdddd", "rrrrryrrrrd", "rhrrryrrrrd", "rhrrryrrrrd", "rrrrryrrrrd", "ddddgygdddd"],
    palette: { r: "#dc3d2c", d: "#a82a20", h: "#f58a74", y: "#fbd14b", g: "#c98a1e" },
    flips: false,
  },
  candyCane: {
    rows: ["..rrww..", ".wwrrww.", ".ww..rr.", ".rr..rr.", ".rr..ww.", ".....ww.", ".....rr.", ".....rr.", ".....ww.", ".....ww.", ".....rr.", ".....rr."],
    palette: { r: "#dc3d2c", w: "#f3d5d0" },
    flips: false,
  },
  candy: {
    rows: ["p....ooo....p", "pp.oowwooo.pp", "ppooowwooowpp", "pp.oooowwo.pp", "p....ooo....p"],
    palette: { p: "#8a5fb0", o: "#ea8530", w: "#ffe0a0" },
    flips: false,
  },
  mooncake: {
    rows: ["..dbdbdbd..", ".dbbbbbbbd.", "dbbdbbbdbbd", "bbdbbdbbdbb", "dbbbdYdbbbd", "bbdbYYYbdbb", "dbbbdYdbbbd", "bbdbbdbbdbb", "dbbdbbbdbbd", ".dbbbbbbbd.", "..dbdbdbd.."],
    palette: { d: "#a8642a", b: "#dd9a4c", Y: "#fbd978" },
    flips: false,
  },
  goldStar: {
    rows: [".....y.....", ".....y.....", "....yYy....", "....yYy....", "yyyyYYYyyyy", ".yyYYYYyyy.", "..yyYYyyy..", "..yyyyyyy..", "..yyy.yyy..", ".yyy...yyy.", ".y.......y."],
    palette: { y: "#f0b429", Y: "#fbdc7a" },
    flips: true,
  },
};

export const DROP_FRAMES = 12;

/** A falling thing in every position of its tumble. Flat ones turn edge-on, the others rock from side to side. */
export function drop(kind: DropKind): HTMLCanvasElement[] {
  const { rows, palette, flips } = DROPS[kind];
  const [w, h] = [rows[0].length, rows.length];
  const size = Math.ceil(Math.hypot(w, h)) | 1;
  const middle = (size - 1) / 2;
  return Array.from({ length: DROP_FRAMES }, (_, i) => {
    const turn = (i / DROP_FRAMES) * Math.PI * 2;
    const angle = flips ? 0.15 : Math.sin(turn) * 0.5;
    const squash = flips ? Math.max(0.2, Math.abs(Math.cos(turn))) : 1;
    return sheet(size, size, (ctx) => {
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const [dx, dy] = [(x - middle) / squash, y - middle];
          const u = Math.round(dx * Math.cos(angle) + dy * Math.sin(angle) + (w - 1) / 2);
          const v = Math.round(dy * Math.cos(angle) - dx * Math.sin(angle) + (h - 1) / 2);
          const color = palette[rows[v]?.[u]];
          if (color) dot(ctx, x, y, color);
        }
    });
  });
}
