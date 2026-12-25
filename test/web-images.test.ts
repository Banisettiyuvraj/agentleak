// Web PNG assets are build-generated in pure Node (no Pillow, no
// committed binaries) so GitHub Pages CI produces them from source.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// @ts-expect-error plain .mjs build script, no type declarations
import { generateWebImages, makeIconPng, makeOgImagePng } from "../scripts/make-web-images.mjs";

function pngSize(buf: Buffer): [number, number] {
  assert.deepEqual([...buf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], "PNG signature");
  assert.equal(buf.toString("ascii", 12, 16), "IHDR");
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

test("generateWebImages writes og/icon/apple PNGs at exact dimensions", async () => {
  const dir = mkdtempSync(join(tmpdir(), "agentleak-images-"));
  const written: string[] = await generateWebImages(dir);
  assert.deepEqual(written.sort(),
    ["apple-touch-icon.png", "icon-192.png", "icon-512.png", "og-image.png"]);
  const dims = (f: string) => pngSize(readFileSync(join(dir, f)));
  assert.deepEqual(dims("og-image.png"), [1200, 630]);
  assert.deepEqual(dims("icon-192.png"), [192, 192]);
  assert.deepEqual(dims("icon-512.png"), [512, 512]);
  assert.deepEqual(dims("apple-touch-icon.png"), [180, 180]);
});

test("icon/og generators are deterministic and non-trivial", () => {
  assert.ok(makeIconPng(192).equals(makeIconPng(192)), "icon deterministic");
  assert.ok(makeOgImagePng().equals(makeOgImagePng()), "og deterministic");
  assert.ok(makeOgImagePng().length > 5000, "og image has real content");
});
