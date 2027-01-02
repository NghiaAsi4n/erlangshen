// Makes the desktop app's icon files again from icon.svg and icon-small.svg.
// Both are pixel art: icon.svg is drawn on 32 x 32, so it is sharp at every multiple of that, icon-small.svg on 16 x 16.
// Run from the repository root: node scripts/make-desktop-icons.mjs
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ICONS = "apps/desktop/src-tauri/icons";
const SOURCES = [["icon-small.svg", [16]], ["icon.svg", [24, 32, 48, 64, 128, 256, 512]]];
// Tauri uses the first image for the window, so 48 px comes first: it stays sharp on scaled displays
const ICO_SIZES = [48, 32, 24, 16, 64, 256];

const out = mkdtempSync(join(tmpdir(), "erlangshen-icons-"));
try {
  for (const [source, sizes] of SOURCES) {
    execFileSync(process.execPath, ["node_modules/@tauri-apps/cli/tauri.js", "icon", `${ICONS}/${source}`, "--output", out, "--png", sizes.join(",")]);
  }
  const png = (size) => join(out, `${size}x${size}.png`);
  copyFileSync(png(32), `${ICONS}/32x32.png`);
  copyFileSync(png(128), `${ICONS}/128x128.png`);
  copyFileSync(png(512), `${ICONS}/icon.png`);

  const images = ICO_SIZES.map((size) => ({ size, data: readFileSync(png(size)) }));
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const entry = 6 + 16 * i;
    header.writeUInt8(size % 256, entry); // 0 stands for 256
    header.writeUInt8(size % 256, entry + 1);
    header.writeUInt16LE(1, entry + 4); // colour planes
    header.writeUInt16LE(32, entry + 6); // bits per pixel
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  writeFileSync(`${ICONS}/icon.ico`, Buffer.concat([header, ...images.map(({ data }) => data)]));
} finally {
  rmSync(out, { recursive: true, force: true });
}
