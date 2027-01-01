import type { DropKind, GroundKind, HangKind } from "./scene";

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

/** Plants and objects that stand on the bottom edge. */
export function ground(kind: GroundKind, grass: string[] = [], seed = 7): HTMLCanvasElement {
  const random = seeded(seed * 911);
  switch (kind) {
    case "kumquat":
      return sheet(76, 92, (ctx) => {
        // foliage in three tones, then fruit, then a blue and white pot
        for (const [color, shift, size] of [["#3f7238", 1, 1], ["#5a9549", 0, 0.9], ["#7db763", -2, 0.55]] as const)
          for (let i = 0; i < 44; i++) {
            const h = (i * 7) % 62;
            const half = 4 + h * 0.4;
            disc(ctx, Math.round(38 + shift + (random() * 2 - 1) * half), 6 + h, Math.round((4 + random() * 3) * size), color);
          }
        for (let i = 0; i < 34; i++) {
          const h = 4 + ((i * 11) % 62);
          const x = Math.round(38 + (random() * 2 - 1) * (3 + h * 0.36));
          disc(ctx, x, 6 + h, 2, "#d9701c");
          dot(ctx, x - 1, 5 + h, "#f9a53a", 3, 2);
          dot(ctx, x - 1, 5 + h, "#ffe0a0");
        }
        dot(ctx, 34, 74, "#6b4a3a", 8, 4);
        for (let y = 0; y < 15; y++) {
          const half = y < 3 ? 17 : 15 - Math.floor(y / 4);
          dot(ctx, 38 - half - 1, 77 + y, "#9fb4cf", half * 2 + 2);
          dot(ctx, 38 - half, 77 + y, y === 3 ? "#9fb4cf" : "#f4f6fa", half * 2);
          dot(ctx, 38 + half - 4, 77 + y, "#cfd9e8", 4);
        }
        dot(ctx, 21, 78, "#4f78b0", 34);
        for (let x = 26; x < 50; x += 6) stamp(ctx, [".b..", "bbb.", "b.bb", ".bb."], { b: "#4f78b0" }, x, 83);
        // red ribbon
        dot(ctx, 36, 79, "#dc3d2c", 5, 4);
        dot(ctx, 35, 83, "#a82a20", 2, 6);
        dot(ctx, 40, 83, "#a82a20", 2, 6);
      });
    case "banhChung":
      return sheet(88, 46, (ctx) => {
        const cake = (x: number, y: number) => {
          dot(ctx, x, y, "#335f2e", 30, 24);
          dot(ctx, x + 1, y + 1, "#4f8a42", 28, 21);
          for (let i = 3; i < 28; i += 5) dot(ctx, x + i, y + 1, "#62a053", 1, 21);
          for (const c of [8, 20]) dot(ctx, x + c, y, "#dc3d2c", 2, 24);
          for (const r of [6, 15]) dot(ctx, x, y + r, "#dc3d2c", 30, 2);
          dot(ctx, x + 9, y + 10, "#fbd978", 12, 4);
        };
        cake(6, 22);
        cake(38, 22);
        cake(22, 0);
        // lucky money envelopes leaning on the cakes
        for (const [x, y] of [[66, 24], [74, 27]]) {
          dot(ctx, x, y, "#a82a20", 13, 46 - y);
          dot(ctx, x + 1, y + 1, "#dc3d2c", 11, 44 - y);
          dot(ctx, x + 1, y + 5, "#fbd978", 11);
          disc(ctx, x + 6, y + 10, 2, "#fbd978");
          dot(ctx, x + 6, y + 10, "#a82a20");
        }
      });
    case "pine":
      return sheet(120, 78, (ctx) => {
        const tree = (cx: number, top: number, tall: number) => {
          dot(ctx, cx - 2, 70, "#6b4a3a", 5, 8);
          for (let y = 0; y < tall; y++) {
            const tier = Math.floor(tall / 4);
            const half = Math.round(2 + (y % tier) * 0.62 + Math.floor(y / tier) * 3.2);
            dot(ctx, cx - half, top + y, "#3f7a5a", half * 2 + 1);
            dot(ctx, cx + Math.round(half / 3), top + y, "#2f6049", Math.ceil((half * 2) / 3));
            if (y % tier < 3) dot(ctx, cx - half, top + y, "#ffffff", half + 1);
            if (y % tier === tier - 1) for (let x = -half; x <= half; x += 3) dot(ctx, cx + x, top + y, "#ffffff", 2);
          }
        };
        tree(30, 8, 62);
        tree(66, 26, 44);
        tree(94, 38, 32);
        for (let x = 0; x < 120; x++) {
          const h = Math.round(8 + Math.sin(x / 17) * 3 - Math.max(0, x - 70) * 0.13);
          if (h > 0) {
            dot(ctx, x, 78 - h, grass[0], 1, h);
            dot(ctx, x, 78 - h, grass[1]);
          }
        }
      });
    case "pumpkin":
      return sheet(74, 40, (ctx) => {
        const pumpkin = (cx: number, cy: number, r: number) => {
          for (const [dx, color] of [[-r * 0.7, "#c95f1e"], [r * 0.7, "#c95f1e"], [0, "#ea8530"]] as const) disc(ctx, Math.round(cx + dx), cy, r, color);
          dot(ctx, cx - 1, cy - r - 4, "#5f7f3a", 3, 5);
          const e = Math.round(r / 2);
          for (const side of [-1, 1]) stamp(ctx, [".y.", "yyy", "yyy"], { y: "#ffe08a" }, cx + side * e - 1, cy - 4);
          for (let x = -e - 2; x <= e + 2; x++) dot(ctx, cx + x, cy + 4 + (x % 3 === 0 ? 1 : 0), "#ffe08a", 1, 2);
        };
        pumpkin(26, 24, 13);
        pumpkin(56, 29, 9);
        blades(ctx, 74, 40, grass, random, 7);
      });
    case "lotus":
      return sheet(120, 56, (ctx) => {
        const leaf = (x: number, y: number, w: number) => {
          dot(ctx, x + w / 2, y, "#5f9a63", 1, 56 - y);
          for (let j = 0; j < 7; j++) {
            const inset = [5, 2, 1, 0, 1, 3, 7][j];
            dot(ctx, x + inset, y + j, j < 3 ? "#8cc28a" : "#5f9a63", w - inset * 2);
          }
          dot(ctx, x + w / 2 - 4, y + 2, "#b5dcae", 7);
        };
        const flower = (x: number, y: number) => {
          dot(ctx, x + 8, y + 10, "#5f9a63", 1, 56 - y);
          stamp(
            ctx,
            [
              "........p........",
              ".......ppp.......",
              "...p..pplpp..p...",
              "...pp.pplpp.pp...",
              ".p.ppppplpppps.p.",
              ".ppplpppppppslps.",
              "..pplppppppsspp..",
              "..ppplppppspps...",
              "...ppppsssppps...",
              "....sspyyypss....",
              "......sssss......",
            ],
            { p: "#f6a5b8", l: "#fcd9e1", s: "#e46c8c", y: "#fbd14b" },
            x,
            y,
          );
        };
        leaf(0, 36, 34);
        leaf(70, 30, 30);
        leaf(38, 44, 26);
        leaf(96, 46, 22);
        flower(22, 14);
        flower(54, 24);
        stamp(ctx, ["..p..", ".plp.", ".pls.", ".pps.", "..s.."], { p: "#f6a5b8", l: "#fcd9e1", s: "#e46c8c" }, 90, 18);
        dot(ctx, 92, 23, "#5f9a63", 1, 33);
      });
    default:
      return sheet(170, 34, (ctx) => blades(ctx, 170, 34, grass, random, 24));
  }
}

/** Grass that gets shorter away from the corner, with a few small flowers. */
function blades(ctx: Ctx, width: number, height: number, colors: string[], random: () => number, tall: number) {
  for (let x = 0; x < width; x++) {
    const reach = 1 - x / width;
    const h = Math.round((0.25 + random() * 0.75) * tall * reach + 2 * reach);
    const lean = random() < 0.5 ? 1 : -1;
    const color = colors[Math.floor(random() * colors.length)];
    dot(ctx, x, height - h, color, 1, h);
    if (h > 8) dot(ctx, x + lean, height - h - 2, color, 1, 3);
    if (x % 13 === 6 && reach > 0.2 && tall > 10) {
      const top = height - h - 6;
      dot(ctx, x, top + 2, colors[1], 1, h + 4);
      stamp(ctx, [".w.", "wyw", ".w."], { w: random() < 0.5 ? "#ffffff" : "#f6a5b8", y: "#e9a520" }, x - 1, top);
      for (const [dx, dy] of [[-1, 0], [1, 0], [-1, 2], [1, 2]]) dot(ctx, x + dx, top + dy, "#e3b7bf");
    }
  }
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
