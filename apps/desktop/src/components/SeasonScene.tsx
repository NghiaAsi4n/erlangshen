import { useEffect, useRef } from "react";
import { DROP_FRAMES, artPixel, branch, cloud, dot, drop, flyer, ground, hanging, skyBody, type Ctx } from "../pixelArt";
import type { DropKind, FallKind, Scene } from "../scene";

const FRAMES_PER_SEC = 15;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  color: string;
}

interface Drop extends Omit<Particle, "color"> {
  kind: DropKind;
  /** Frames spent lying on the ground. */
  rested: number;
}

interface Spark extends Particle {
  life: number;
}

/** Pixel-art scenery for the season or holiday, drawn behind the start screen. */
export function SeasonScene({ scene }: { scene: Scene }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const draw = createPainter(scene);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let request = 0;
    let last = 0;
    let frame = 0;

    const resize = () => {
      const size = artPixel();
      canvas.width = Math.ceil(canvas.parentElement!.clientWidth / size);
      canvas.height = Math.ceil(canvas.parentElement!.clientHeight / size);
      canvas.style.width = `${canvas.width * size}px`;
      canvas.style.height = `${canvas.height * size}px`;
      draw(ctx, frame);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas.parentElement!);

    // The browser stops these callbacks while the window is hidden
    const tick = (now: number) => {
      request = requestAnimationFrame(tick);
      if (now - last < 1000 / FRAMES_PER_SEC - 4) return;
      last = now;
      draw(ctx, ++frame);
    };
    if (!still) request = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(request);
      observer.disconnect();
    };
  }, [scene]);

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
      // Fade out behind the greeting and the composer
      style={{ maskImage: "radial-gradient(ellipse 400px 150px at 50% 50%, rgb(0 0 0 / 0.12) 70%, black 130%)" }}
    >
      <canvas ref={canvasRef} className="absolute bottom-0 left-0" style={{ imageRendering: "pixelated" }} />
    </div>
  );
}

function createPainter(scene: Scene): (ctx: Ctx, frame: number) => void {
  const left = scene.branches && branch(scene.branches.left, 4242);
  const right = scene.branches && branch(scene.branches.right, 977);
  const hang = scene.hang && hanging(scene.hang);
  const sky = scene.sky && skyBody(scene.sky);
  const clouds = scene.clouds ? [cloud(true), cloud(false)] : [];
  const plants = scene.ground?.map((kind, i) => ground(kind, scene.grass, i + 3));
  const flyers = scene.flyers && ["#f08a5d", "#7fa8dc", "#e9a520"].map((color) => flyer(scene.flyers!, color));
  const dropFrames = new Map(scene.drops?.kinds.map((kind) => [kind, drop(kind)]));
  const drops: Drop[] = [];
  const falling: Particle[] = [];
  let sparks: Spark[] = [];

  return (ctx, frame) => {
    const { width: w, height: h } = ctx.canvas;
    const t = frame / FRAMES_PER_SEC;
    ctx.clearRect(0, 0, w, h);

    if (sky) ctx.drawImage(sky, Math.round(w * 0.8), Math.round(h * 0.07));
    clouds.forEach((image, i) => {
      for (const offset of [0, 0.5]) {
        const x = ((offset + i * 0.27 + (t * (i + 1.5)) / w) % 1) * (w + 90) - 85;
        ctx.drawImage(image, Math.round(x), Math.round(h * (0.06 + i * 0.1 + offset * 0.1)));
      }
    });
    if (scene.fireworks) sparks = stepFireworks(ctx, sparks, frame, w, h);

    if (left) drawBranch(ctx, left, t, w, false);
    if (right) drawBranch(ctx, right, t + 1.7, w, true);
    if (scene.hang) drawHanging(ctx, scene.hang, hang, t, w);

    if (plants) {
      ctx.drawImage(plants[0], scene.ground![0] === "kumquat" ? 14 : 0, h - plants[0].height);
      if (scene.ground![1] === "banhChung") ctx.drawImage(plants[1], w - plants[1].width - 14, h - plants[1].height);
      else {
        ctx.save();
        ctx.scale(-1, 1);
        ctx.drawImage(plants[1], -w, h - plants[1].height);
        ctx.restore();
      }
    }

    flyers?.forEach((wings, i) => {
      const x = w * (0.5 + 0.44 * Math.sin(t * 0.13 + i * 2.1));
      const y = h * (0.62 + 0.2 * Math.sin(t * 0.31 + i * 1.3)) + 5 * Math.sin(t * 2 + i);
      ctx.drawImage(wings[(frame >> 1) % 2], Math.round(x), Math.round(scene.flyers === "bat" ? y - h * 0.4 : y));
    });

    if (scene.firecrackers) {
      sparks.push(...drawFirecrackers(ctx, t, Math.round(w * 0.235), h));
      sparks.push(...drawFirecrackers(ctx, t + 9, Math.round(w * 0.775), h));
      if (!scene.fireworks) sparks = stepSparks(ctx, sparks);
    }

    if (scene.drops) {
      const { kinds, count } = scene.drops;
      while (drops.length < count) drops.push(spawnDrop(kinds, w, h, true));
      drops.forEach((d, i) => {
        const image = dropFrames.get(d.kind)![Math.floor(d.phase) % DROP_FRAMES];
        const floor = h - image.height / 2 - 4;
        if (d.y < floor) {
          d.y += d.vy;
          d.x += Math.sin(t * 1.1 + i) * 0.4;
          d.phase += d.vx;
        } else if (++d.rested > FRAMES_PER_SEC * 5) drops[i] = spawnDrop(kinds, w, h, false);
        // Blink away like an item in an old video game
        if (d.rested < FRAMES_PER_SEC * 4 || frame % 4 < 2)
          ctx.drawImage(image, Math.round(d.x - image.width / 2), Math.round(d.y - image.height / 2));
      });
    }

    if (scene.fall) {
      const { kind, colors, count } = scene.fall;
      while (falling.length < count) falling.push(spawn(kind, colors, w, h, true));
      falling.forEach((p, i) => {
        p.x += p.vx + (kind === "rain" ? 0 : Math.sin(t * 1.3 + p.phase) * 0.35);
        p.y += p.vy;
        if (p.y > h + 4 || p.y < -24 || p.x < -12 || p.x > w + 12) falling[i] = spawn(kind, colors, w, h, false);
        else drawFalling(ctx, kind, p, frame, h);
      });
    }
  };
}

function spawnDrop(kinds: DropKind[], w: number, h: number, anywhere: boolean): Drop {
  const r = Math.random;
  return {
    kind: kinds[Math.floor(r() * kinds.length)],
    x: 12 + r() * (w - 24),
    // Spread the first ones out above the window too, so that they do not all land together
    y: anywhere ? r() * h * 1.6 - h * 0.8 : -12 - r() * h * 0.5,
    vx: 0.2 + r() * 0.25,
    vy: 0.9 + r() * 0.8,
    phase: r() * DROP_FRAMES,
    rested: 0,
  };
}

/** A string of firecrackers that burns from the bottom up, then a new one drops in. Returns the scraps of paper. */
function drawFirecrackers(ctx: Ctx, t: number, x: number, h: number): Spark[] {
  const full = Math.min(15, Math.floor(h / 26));
  const now = t % 18;
  const left = now < 5 ? full : Math.ceil(full * (1 - (now - 5) / 9));
  if (left <= 0) return [];
  const offset = now < 0.6 ? Math.round((now / 0.6 - 1) * full * 5) : 0;
  const end = 10 + left * 5 + offset;
  dot(ctx, x, 0, "#d99a2b", 1, Math.max(0, end));
  for (let i = 0; i < left; i++) {
    const y = 10 + i * 5 + offset;
    const sway = Math.round(Math.sin(t * 1.4 + i * 0.12) * (i / full) * 2);
    for (const side of [-5, 1]) {
      const lower = side > 0 ? 2 : 0;
      dot(ctx, x + side + sway, y + lower, "#dc3d2c", 5, 3);
      dot(ctx, x + side + sway, y + lower, "#f58a74", 3);
      dot(ctx, x + side + sway + (side < 0 ? 0 : 4), y + lower, "#fbd978", 1, 3);
    }
  }
  if (now < 5) return [];

  const burst = Math.floor(t * FRAMES_PER_SEC) % 3;
  const reach = [7, 5, 3][burst];
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + burst;
    for (let r = 2; r <= reach; r++) dot(ctx, x + Math.cos(angle) * r, end + Math.sin(angle) * r, r < 4 ? "#fff1b0" : "#f0a030");
  }
  return Array.from({ length: 2 }, () => ({
    x,
    y: end,
    vx: (Math.random() - 0.5) * 5,
    vy: (Math.random() - 0.7) * 3,
    phase: 0,
    color: Math.random() < 0.7 ? "#dc3d2c" : "#fbd14b",
    life: 18 + Math.random() * 16,
  }));
}

/** Each column moves a little more the further it is from the trunk. */
function drawBranch(ctx: Ctx, image: HTMLCanvasElement, t: number, w: number, mirrored: boolean) {
  const reach = Math.min(image.width, Math.round(w * 0.36));
  ctx.save();
  if (mirrored) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  for (let x = 0; x < reach; x += 3) {
    const dy = Math.round(Math.sin(t * 1.1 - x * 0.012) * 3 * (x / image.width) ** 1.5);
    ctx.drawImage(image, x, 0, 3, image.height, x, dy - 3, 3, image.height);
  }
  ctx.restore();
}

function drawHanging(ctx: Ctx, kind: string, image: HTMLCanvasElement | undefined, t: number, w: number) {
  if (image) {
    for (const [at, drop, phase] of [[0.16, 104, 0], [0.31, 46, 1.4], [0.69, 42, 2.3], [0.85, 110, 0.8]]) {
      const swing = Math.sin(t * 1.2 + phase) * 4;
      const total = drop + image.height;
      const x = Math.round(w * at);
      for (let y = 0; y < drop; y++) dot(ctx, x + Math.round((swing * y) / total), y, "#b5533c");
      for (let y = 0; y < image.height; y++) {
        const shift = Math.round((swing * (drop + y)) / total);
        ctx.drawImage(image, 0, y, image.width, 1, x - (image.width >> 1) + shift, drop + y, image.width, 1);
      }
    }
    return;
  }

  // Strings of lights or flags that sag between fixed points
  const span = 130;
  const colors = kind === "flags" ? ["#dc3d2c", "#fbd14b"] : ["#ee5a3c", "#fbd14b", "#6ba653", "#5b9bd8"];
  for (let x = 0; x < w; x++) {
    const u = (x % span) / span;
    const y = Math.round(6 + 4 * u * (1 - u) * 24 + Math.sin(t + x / 60) * 1.2);
    dot(ctx, x, y, kind === "flags" ? "#b08a5a" : "#4c8541");
    if (x % 13 !== 6) continue;
    const i = Math.floor(x / 13);
    if (kind === "flags") {
      for (let row = 0; row < 8; row++) dot(ctx, x - 4 + Math.ceil(row / 2) + Math.round((Math.sin(t * 2 + i) * row) / 8), y + 1 + row, colors[i % 2], 9 - Math.ceil(row / 2) * 2);
    } else {
      const lit = (Math.floor(t * 1.5) + i) % 3 !== 0;
      dot(ctx, x - 1, y + 2, lit ? colors[i % 4] : "#d5d5d0", 3, 4);
      dot(ctx, x, y + 1, "#4c8541");
      if (lit) dot(ctx, x - 1, y + 2, "#ffffff");
    }
  }
}

function spawn(kind: FallKind, colors: string[], w: number, h: number, anywhere: boolean): Particle {
  const r = Math.random;
  const rises = kind === "balloons" || kind === "hearts";
  const speed = { petals: 0.45, leaves: 0.55, snow: 0.5, rain: 7, hearts: -0.45, balloons: -0.55 }[kind];
  return {
    x: r() * w,
    y: anywhere ? r() * h : rises ? h + 3 : -4,
    vx: kind === "rain" ? -1 : kind === "petals" || kind === "leaves" ? 0.15 + r() * 0.2 : 0,
    vy: speed * (0.7 + r() * 0.7),
    phase: r() * 7,
    color: colors[Math.floor(r() * colors.length)],
  };
}

function drawFalling(ctx: Ctx, kind: FallKind, p: Particle, frame: number, h: number) {
  const { x, y, color } = p;
  const turn = (Math.floor(frame / 5 + p.phase) % 4) as 0 | 1 | 2 | 3;
  switch (kind) {
    case "rain":
      dot(ctx, x, y, color, 1, 6);
      if (y > h - 9) dot(ctx, x - 3, h - 2, color, 7);
      break;
    case "snow":
      dot(ctx, x, y, color, p.phase > 4 ? 2 : 1, p.phase > 4 ? 2 : 1);
      if (p.phase > 6) for (const [dx, dy] of [[-1, 0], [2, 1], [0, 2], [1, -1]]) dot(ctx, x + dx, y + dy, color);
      break;
    case "hearts":
      dot(ctx, x, y, color, 2);
      dot(ctx, x + 3, y, color, 2);
      dot(ctx, x - 1, y + 1, color, 7, 2);
      dot(ctx, x, y + 3, color, 5);
      dot(ctx, x + 1, y + 4, color, 3);
      dot(ctx, x + 2, y + 5, color);
      break;
    case "balloons":
      dot(ctx, x + 2, y, color, 5, 11);
      dot(ctx, x + 1, y + 1, color, 7, 9);
      dot(ctx, x, y + 3, color, 9, 5);
      dot(ctx, x + 2, y + 3, "#ffffff", 1, 3);
      for (let i = 0; i < 10; i++) dot(ctx, x + 4 + Math.round(Math.sin(i / 2 + p.phase)), y + 11 + i, "#b9b9b3");
      break;
    case "leaves":
      dot(ctx, x, y, color, [5, 4, 2, 4][turn], [2, 3, 4, 3][turn]);
      dot(ctx, x + [5, 3, 1, -1][turn], y + [0, 3, 4, 3][turn], "#a8431d");
      break;
    default:
      dot(ctx, x, y, color, [3, 2, 1, 2][turn], [1, 2, 3, 2][turn]);
      if (turn % 2) dot(ctx, x + 1, y + 1, "#ffffff80");
  }
}

/** A new burst about every two seconds, kept to the sides and away from the text. */
function stepFireworks(ctx: Ctx, sparks: Spark[], frame: number, w: number, h: number): Spark[] {
  if (frame % 28 === 1) {
    const side = Math.random() < 0.5 ? 0.08 + Math.random() * 0.22 : 0.7 + Math.random() * 0.22;
    const colors = [["#e2452f", "#f59a7a"], ["#e9a520", "#fbd978"], ["#e46c8c", "#f9c6d2"], ["#5b9bd8", "#b4d2f0"]][Math.floor(Math.random() * 4)];
    for (let i = 0; i < 44; i++) {
      const angle = (i / 22) * Math.PI * 2;
      const speed = i < 22 ? 2.5 : 1.4;
      sparks.push({
        x: w * side,
        y: h * (0.2 + (frame % 5) * 0.035),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        phase: 0,
        color: colors[i < 22 ? 0 : 1],
        life: 26 + Math.random() * 8,
      });
    }
  }
  return stepSparks(ctx, sparks);
}

function stepSparks(ctx: Ctx, sparks: Spark[]): Spark[] {
  for (const s of sparks) {
    dot(ctx, s.x, s.y, s.color, s.life > 14 ? 2 : 1, s.life > 14 ? 2 : 1);
    if (s.life > 8) dot(ctx, s.x - s.vx * 1.6, s.y - s.vy * 1.6, s.color);
    s.x += s.vx;
    s.y += s.vy;
    s.vx *= 0.92;
    s.vy = s.vy * 0.92 + 0.05;
    s.life--;
  }
  return sparks.filter((s) => s.life > 0);
}
