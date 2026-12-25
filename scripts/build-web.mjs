// Build the static Slice 1 site into dist/ (GitHub Pages ready).
import { build } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";

await rm("dist", { recursive: true, force: true });
await mkdir("dist/assets", { recursive: true });

await build({
  entryPoints: ["web/app.ts"],
  bundle: true,
  minify: true,
  format: "iife",
  target: ["es2022"],
  outfile: "dist/assets/app.js",
});

await cp("web/index.html", "dist/index.html");
await cp("web/terms.html", "dist/terms.html");
await cp("web/privacy.html", "dist/privacy.html");
await cp("web/refund.html", "dist/refund.html");
await cp("web/styles.css", "dist/styles.css");
await cp("web/favicon.svg", "dist/favicon.svg");
console.log("Built dist/ (index.html, terms/privacy/refund.html, styles.css, favicon.svg, assets/app.js)");
