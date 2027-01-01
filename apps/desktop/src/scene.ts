import { holidayOn, isTetSeason, seasonOf } from "./greeting";
import { lunarDate } from "./lunar";

export type FallKind = "petals" | "leaves" | "snow" | "rain" | "hearts" | "balloons";
export type HangKind = "lantern" | "star" | "lights" | "flags";
export type GroundKind = "kumquat" | "banhChung" | "grass" | "pine" | "pumpkin" | "lotus";

export type DropKind = "luckyMoney" | "coin" | "ingot" | "gift" | "candyCane" | "candy" | "mooncake" | "goldStar";

export interface Scene {
  /** Blossom or leaf colours of the branches in the top corners: petal, shade, heart. */
  branches?: { left: string[]; right: string[] };
  hang?: HangKind;
  sky?: "sun" | "moon";
  clouds?: boolean;
  ground?: [GroundKind, GroundKind];
  grass?: string[];
  fall?: { kind: FallKind; colors: string[]; count: number };
  /** Things that tumble down and lie on the bottom edge for a while. */
  drops?: { kinds: DropKind[]; count: number };
  firecrackers?: boolean;
  flyers?: "butterfly" | "bat";
  fireworks?: boolean;
}

const PEACH = ["#f6a5b8", "#e46c8c", "#f7d774"];
const APRICOT = ["#fbd14b", "#e9a520", "#c9611f"];
const FLAME = ["#ee5a3c", "#c9341f", "#f7d774"];
const MAPLE = ["#eb9a3c", "#cf6428", "#a8431d"];
const SNOWY = ["#ffffff", "#c9d8ea", "#e8f0f8"];
const GREEN = ["#9ccb7c", "#6ba653", "#4c8541"];
const GOLDEN = ["#e7c46a", "#cf9b3f", "#a87428"];
const FROST = ["#dfeaf4", "#c3d5e6", "#a9bfd6"];

const SCENES = {
  tet: {
    branches: { left: PEACH, right: APRICOT },
    hang: "lantern",
    ground: ["kumquat", "banhChung"],
    fall: { kind: "petals", colors: ["#f6a5b8", "#e46c8c", "#fbd14b"], count: 36 },
    drops: { kinds: ["luckyMoney", "luckyMoney", "luckyMoney", "coin", "coin", "ingot"], count: 32 },
    firecrackers: true,
  },
  spring: {
    branches: { left: PEACH, right: PEACH },
    ground: ["grass", "grass"],
    grass: GREEN,
    flyers: "butterfly",
    fall: { kind: "petals", colors: ["#f6a5b8", "#f9c6d2"], count: 40 },
  },
  summer: {
    branches: { left: FLAME, right: FLAME },
    sky: "sun",
    clouds: true,
    ground: ["grass", "grass"],
    grass: GREEN,
    flyers: "butterfly",
    fall: { kind: "petals", colors: ["#ee5a3c", "#c9341f"], count: 9 },
  },
  autumn: {
    branches: { left: MAPLE, right: MAPLE },
    clouds: true,
    ground: ["grass", "grass"],
    grass: GOLDEN,
    fall: { kind: "leaves", colors: ["#eb9a3c", "#cf6428", "#e7c46a"], count: 36 },
  },
  winter: {
    branches: { left: SNOWY, right: SNOWY },
    ground: ["pine", "pine"],
    grass: FROST,
    fall: { kind: "snow", colors: ["#c9d8ea", "#b4c8de"], count: 60 },
  },
  rainy: {
    clouds: true,
    ground: ["lotus", "lotus"],
    fall: { kind: "rain", colors: ["#b4cbe2", "#9dbad6"], count: 70 },
  },
  dry: {
    branches: { left: APRICOT, right: APRICOT },
    sky: "sun",
    clouds: true,
    ground: ["grass", "grass"],
    grass: GREEN,
    flyers: "butterfly",
    fall: { kind: "petals", colors: ["#fbd14b", "#e9a520"], count: 10 },
  },
  christmas: {
    hang: "lights",
    ground: ["pine", "pine"],
    drops: { kinds: ["gift", "candyCane"], count: 10 },
    grass: FROST,
    fall: { kind: "snow", colors: ["#c9d8ea", "#b4c8de"], count: 60 },
  },
  midAutumn: {
    hang: "star",
    sky: "moon",
    clouds: true,
    ground: ["lotus", "grass"],
    grass: GREEN,
    fall: { kind: "petals", colors: ["#f7d774"], count: 8 },
    drops: { kinds: ["mooncake"], count: 8 },
  },
  vuLan: {
    sky: "moon",
    clouds: true,
    ground: ["lotus", "lotus"],
    fall: { kind: "petals", colors: ["#f6a5b8", "#f9c6d2"], count: 14 },
  },
  halloween: {
    sky: "moon",
    branches: { left: MAPLE, right: MAPLE },
    ground: ["pumpkin", "pumpkin"],
    grass: GOLDEN,
    flyers: "bat",
    fall: { kind: "leaves", colors: ["#eb9a3c", "#a8431d"], count: 12 },
    drops: { kinds: ["candy"], count: 10 },
  },
  love: {
    branches: { left: PEACH, right: PEACH },
    ground: ["grass", "grass"],
    grass: GREEN,
    fall: { kind: "hearts", colors: ["#e46c8c", "#f6a5b8"], count: 18 },
  },
  national: {
    hang: "flags",
    clouds: true,
    ground: ["lotus", "lotus"],
    drops: { kinds: ["goldStar"], count: 12 },
    fireworks: true,
  },
  children: {
    sky: "sun",
    clouds: true,
    ground: ["grass", "grass"],
    grass: GREEN,
    fall: { kind: "balloons", colors: ["#ee5a3c", "#5b9bd8", "#fbd14b", "#8cc26b"], count: 8 },
  },
} satisfies Record<string, Scene>;

export type SceneName = keyof typeof SCENES;

const HOLIDAY_SCENES: Record<string, SceneName> = {
  valentine: "love",
  womensDay: "love",
  hungKings: "national",
  reunification: "national",
  labour: "national",
  children: "children",
  vuLan: "vuLan",
  nationalDay: "national",
  vnWomensDay: "love",
  teachers: "love",
};

/** Holidays people get ready for start early: Tết at New Year, the others about a week before. */
export function sceneNameOn(date: Date, south = false): SceneName {
  const holiday = holidayOn(date);
  if (holiday && holiday in HOLIDAY_SCENES) return HOLIDAY_SCENES[holiday];
  if (isTetSeason(date)) return "tet";

  const day = date.getDate();
  const month = date.getMonth() + 1;
  const lunar = lunarDate(date);
  if (!lunar.leap && lunar.month === 8 && lunar.day >= 8 && lunar.day <= 15) return "midAutumn";
  if (month === 12 && day >= 15 && day <= 25) return "christmas";
  if (month === 10 && day >= 25) return "halloween";
  return seasonOf(month, south) as SceneName;
}

export function sceneOn(date: Date, south = false): Scene {
  const scene: Scene = SCENES[sceneNameOn(date, south)];
  const fireworks = scene.fireworks || ["newYear", "yearEnd", "tetEve", "tet"].includes(holidayOn(date) ?? "");
  return { ...scene, fireworks };
}
