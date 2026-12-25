// Generate the website PNG assets (OG image + PWA/apple icons) in pure
// Node — no Pillow, no committed binaries. GitHub Pages CI runs
// `npm run build:web`, which calls generateWebImages("dist") so the PNGs
// exist in the deployed site even though they are not in the repo.
//
// One logo mark everywhere: coral rounded square (#FF5A3C), cream ring
// (#FAF6EE), ink centre dot (#14181D) — identical ratios to
// web/favicon.svg (64 viewBox: rx 14, ring r15 stroke 7, dot r5.5),
// the inline header SVG and the extension icons (scripts/make-icons.mjs,
// which reuses the encoder + mark from this module).
import { deflateSync } from "node:zlib";
import { mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export const CORAL = [255, 90, 60, 255];
export const CREAM = [250, 246, 238, 255];
export const INK = [20, 24, 29, 255];
export const TEAL = [12, 124, 116, 255];
const MUTED = [74, 85, 96, 255];

// ---- minimal PNG encoder (8-bit RGBA) ------------------------------------
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
export function encodePng(width, height, rgba) {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter: none
    Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4)
      .copy(raw, y * stride + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- tiny RGBA rasterizer with signed-distance anti-aliasing -------------
export class Canvas {
  constructor(width, height, fill = [0, 0, 0, 0]) {
    this.width = width; this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
    if (fill[3] > 0) {
      for (let i = 0; i < this.data.length; i += 4) this.data.set(fill, i);
    }
  }
  blend(x, y, [r, g, b, a], coverage = 1) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const alpha = (a / 255) * Math.min(1, Math.max(0, coverage));
    if (alpha <= 0) return;
    const o = (y * this.width + x) * 4;
    const dstA = this.data[o + 3] / 255;
    const outA = alpha + dstA * (1 - alpha);
    if (outA === 0) return;
    for (let c = 0; c < 3; c++) {
      const src = [r, g, b][c];
      this.data[o + c] = (src * alpha + this.data[o + c] * dstA * (1 - alpha)) / outA;
    }
    this.data[o + 3] = outA * 255;
  }
  /** Fill pixels whose signed distance (<=0 inside) passes, AA at the edge. */
  fillSdf(x0, y0, x1, y1, sdf, color) {
    const xa = Math.max(0, Math.floor(x0)), xb = Math.min(this.width - 1, Math.ceil(x1));
    const ya = Math.max(0, Math.floor(y0)), yb = Math.min(this.height - 1, Math.ceil(y1));
    for (let y = ya; y <= yb; y++) {
      for (let x = xa; x <= xb; x++) {
        const coverage = 0.5 - sdf(x + 0.5, y + 0.5);
        if (coverage > 0) this.blend(x, y, color, coverage);
      }
    }
  }
  rect(x, y, w, h, color) {
    this.fillSdf(x, y, x + w, y + h, (px, py) =>
      Math.max(x - px, px - (x + w), y - py, py - (y + h)), color);
  }
  roundedRect(x, y, w, h, r, color) {
    const cx = x + w / 2, cy = y + h / 2, hx = w / 2 - r, hy = h / 2 - r;
    this.fillSdf(x, y, x + w, y + h, (px, py) => {
      const qx = Math.abs(px - cx) - hx, qy = Math.abs(py - cy) - hy;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
        Math.min(Math.max(qx, qy), 0) - r;
    }, color);
  }
  circle(cx, cy, r, color) {
    this.fillSdf(cx - r, cy - r, cx + r, cy + r,
      (px, py) => Math.hypot(px - cx, py - cy) - r, color);
  }
  ring(cx, cy, rOuter, rInner, color) {
    this.fillSdf(cx - rOuter, cy - rOuter, cx + rOuter, cy + rOuter,
      (px, py) => {
        const d = Math.hypot(px - cx, py - cy);
        return Math.max(d - rOuter, rInner - d);
      }, color);
  }
  toPng() { return encodePng(this.width, this.height, this.data); }
}

/**
 * The one AgentLeak logo mark in a square of side `s` at (x, y).
 * Ratios from favicon.svg's 64-unit viewBox: corner radius 14/64,
 * ring outer 18.5/64, ring inner 11.5/64, dot 5.5/64.
 * `opaque` draws a full-bleed coral square (apple-touch-icon: iOS applies
 * its own mask and fills transparency with black).
 */
export function drawLogoMark(canvas, x, y, s, { opaque = false } = {}) {
  if (opaque) canvas.rect(x, y, s, s, CORAL);
  else canvas.roundedRect(x, y, s, s, (s * 14) / 64, CORAL);
  const cx = x + s / 2, cy = y + s / 2;
  canvas.ring(cx, cy, (s * 18.5) / 64, (s * 11.5) / 64, CREAM);
  canvas.circle(cx, cy, (s * 5.5) / 64, INK);
}

export function makeIconPng(size, { opaque = false } = {}) {
  const canvas = new Canvas(size, size);
  drawLogoMark(canvas, 0, 0, size, { opaque });
  return canvas.toPng();
}

// ---- 5x7 pixel font (only the glyphs the OG image needs) -----------------
const FONT = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  I: [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  N: ["#...#", "##..#", "##..#", "#.#.#", "#..##", "#..##", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  a: [".....", ".....", ".####", "....#", ".####", "#...#", ".####"],
  b: ["#....", "#....", "####.", "#...#", "#...#", "#...#", "####."],
  c: [".....", ".....", ".####", "#....", "#....", "#....", ".####"],
  d: ["....#", "....#", ".####", "#...#", "#...#", "#...#", ".####"],
  e: [".....", ".....", ".###.", "#...#", "#####", "#....", ".###."],
  f: ["..##.", ".#...", ".#...", "####.", ".#...", ".#...", ".#..."],
  g: [".....", ".####", "#...#", "#...#", ".####", "....#", ".###."],
  h: ["#....", "#....", "####.", "#...#", "#...#", "#...#", "#...#"],
  i: ["..#..", ".....", ".##..", "..#..", "..#..", "..#..", ".###."],
  k: ["#....", "#....", "#..#.", "#.#..", "##...", "#.#..", "#..#."],
  l: [".##..", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  m: [".....", ".....", "##.#.", "#.#.#", "#.#.#", "#.#.#", "#.#.#"],
  n: [".....", ".....", "####.", "#...#", "#...#", "#...#", "#...#"],
  o: [".....", ".....", ".###.", "#...#", "#...#", "#...#", ".###."],
  p: [".....", ".....", "####.", "#...#", "####.", "#....", "#...."],
  r: [".....", ".....", "#.##.", "##..#", "#....", "#....", "#...."],
  s: [".....", ".....", ".####", "#....", ".###.", "....#", "####."],
  t: [".#...", ".#...", "####.", ".#...", ".#...", ".#..#", "..##."],
  u: [".....", ".....", "#...#", "#...#", "#...#", "#..##", ".##.#"],
  v: [".....", ".....", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  w: [".....", ".....", "#...#", "#.#.#", "#.#.#", "#.#.#", ".#.#."],
  y: [".....", ".....", "#...#", "#...#", ".####", "....#", ".###."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  ">": ["#....", ".#...", "..#..", "...#.", "..#..", ".#...", "#...."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
};

export function textWidth(text, scale, tracking = Math.max(1, Math.round(scale * 0.7))) {
  return text.length === 0 ? 0 : text.length * (5 * scale + tracking) - tracking;
}

/** Blocky pixel text; `bold` thickens each pixel block by ~22% of scale. */
export function drawText(canvas, text, x, y, scale, color, { bold = false } = {}) {
  const tracking = Math.max(1, Math.round(scale * 0.7));
  const grow = bold ? Math.max(1, Math.round(scale * 0.22)) : 0;
  let cx = x;
  for (const ch of text) {
    const glyph = FONT[ch];
    if (!glyph) throw new Error(`make-web-images: no glyph for ${JSON.stringify(ch)}`);
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row][col] === "#") {
          canvas.rect(cx + col * scale - grow / 2, y + row * scale - grow / 2,
            scale + grow, scale + grow, color);
        }
      }
    }
    cx += 5 * scale + tracking;
  }
  return cx - tracking - x;
}

// ---- OG image (1200x630), same layout as the old Pillow version ----------
export function makeOgImagePng() {
  const W = 1200, H = 630;
  const canvas = new Canvas(W, H, CREAM);
  canvas.rect(0, H - 26, W, 26, TEAL);
  drawLogoMark(canvas, 90, 90, 150);
  drawText(canvas, "AgentLeak", 275, 118, 11, INK, { bold: true });
  drawText(canvas, "DISCOVER > CLOSE > PROVE", 278, 222, 4, TEAL, { bold: true });
  drawText(canvas, "Check your Git for secrets", 92, 330, 7, INK, { bold: true });
  drawText(canvas, "your AI agent leaked.", 92, 410, 7, INK, { bold: true });
  drawText(canvas, "Free - scan runs in your browser - criticals never paywalled",
    92, 512, 3, MUTED);
  return canvas.toPng();
}

/** Write og-image.png, icon-192/512.png and apple-touch-icon.png to outDir. */
export async function generateWebImages(outDir = "dist") {
  await mkdir(outDir, { recursive: true });
  const files = {
    "og-image.png": makeOgImagePng(),
    "icon-192.png": makeIconPng(192),
    "icon-512.png": makeIconPng(512),
    "apple-touch-icon.png": makeIconPng(180, { opaque: true }),
  };
  for (const [name, png] of Object.entries(files)) {
    await writeFile(`${outDir}/${name}`, png);
  }
  return Object.keys(files);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const outDir = process.argv[2] ?? "dist";
  const written = await generateWebImages(outDir);
  console.log(`Web images written to ${outDir}/: ${written.join(", ")}`);
}
