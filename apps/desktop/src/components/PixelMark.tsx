import { useEffect, useState } from "react";
import cloud from "../assets/marks/cloud.png";
import diagonal from "../assets/marks/diagonal.png";
import flame from "../assets/marks/flame.png";
import gold from "../assets/marks/gold.png";
import red from "../assets/marks/red.png";
import tassel from "../assets/marks/tassel.png";
import { t } from "../i18n";
import { artPixel } from "../pixelArt";

/** The spear of Erlang Shen in six drawings, with their size in art pixels. */
const MARKS = {
  cloud: { src: cloud, width: 20, height: 31 },
  gold: { src: gold, width: 19, height: 30 },
  red: { src: red, width: 19, height: 30 },
  flame: { src: flame, width: 27, height: 30 },
  tassel: { src: tassel, width: 15, height: 29 },
  diagonal: { src: diagonal, width: 27, height: 27 },
};

export type Mark = keyof typeof MARKS;
export const MARK_IDS = Object.keys(MARKS) as Mark[];

/** The saved choice. Anything that is not a mark gives the default. */
export function savedMark(value: unknown): Mark {
  return MARK_IDS.find((id) => id === value) ?? "cloud";
}

export function markLabel(mark: Mark): string {
  return {
    cloud: t("Thương trên mây", "Spear on a cloud"),
    gold: t("Thương vàng", "Golden spear"),
    red: t("Thương lưỡi son", "Red spear"),
    flame: t("Thương lửa", "Flaming spear"),
    tassel: t("Thương tua đỏ", "Spear with a red tassel"),
    diagonal: t("Thương đặt chéo", "Slanted spear"),
  }[mark];
}

/** The CSS size of an art pixel, kept current when the window moves to a screen with another display scale. */
export function useArtPixel(): number {
  const [pixel, setPixel] = useState(artPixel);
  useEffect(() => {
    const update = () => setPixel(artPixel());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return pixel;
}

export function PixelMark({ mark }: { mark: Mark }) {
  const pixel = useArtPixel();
  const { src, width, height } = MARKS[mark];
  return <img src={src} alt="" className="max-w-none shrink-0 [image-rendering:pixelated]" style={{ width: width * pixel, height: height * pixel }} />;
}
