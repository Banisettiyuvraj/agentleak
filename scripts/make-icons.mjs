// Generate extension PNG icons from the one AgentLeak logo mark:
// coral rounded square, cream ring, ink centre dot — identical design to
// web/favicon.svg, the inline header SVG and the OG image. The PNG encoder
// and mark live in scripts/make-web-images.mjs (pure Node, no binaries
// committed; CI regenerates everything).
import { mkdir, writeFile } from "node:fs/promises";
import { makeIconPng } from "./make-web-images.mjs";

await mkdir("extension/icons", { recursive: true });
for (const size of [16, 32, 48, 128]) {
  await writeFile(`extension/icons/icon${size}.png`, makeIconPng(size));
}
console.log("Icons written: extension/icons/icon{16,32,48,128}.png");
