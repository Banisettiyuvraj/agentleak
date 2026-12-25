// Generate extension PNG icons from the favicon design (dark rounded square,
// amber ring, red centre dot). Pure Node: minimal PNG encoder via zlib.
import { deflateSync } from "node:zlib";
import { mkdir, writeFile } from "node:fs/promises";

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
function png(size, pixel) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x / size, y / size);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function pixel(u, v) {
  // Rounded-square background (#0b0f14), amber ring, red dot — favicon.svg.
  const r = 0.22, x = Math.abs(u - 0.5), y = Math.abs(v - 0.5);
  const corner = Math.hypot(Math.max(x - (0.5 - r), 0), Math.max(y - (0.5 - r), 0));
  if (corner > r) return [0, 0, 0, 0];
  const d = Math.hypot(u - 0.5, v - 0.5);
  if (d <= 0.078) return [248, 113, 113, 255];
  if (d >= 0.20 && d <= 0.295) return [255, 180, 84, 255];
  return [11, 15, 20, 255];
}

await mkdir("extension/icons", { recursive: true });
for (const size of [16, 32, 48, 128]) {
  await writeFile(`extension/icons/icon${size}.png`, png(size, pixel));
}
console.log("Icons written: extension/icons/icon{16,32,48,128}.png");
