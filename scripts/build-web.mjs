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

// Shared light/dark theme toggle for every page (index + legal/SEO).
await build({
  entryPoints: ["web/theme.ts"],
  bundle: true,
  minify: true,
  format: "iife",
  target: ["es2022"],
  outfile: "dist/theme.js",
});

for (const f of [
  "index.html", "terms.html", "privacy.html", "refund.html",
  "claude-code-settings-leak-checker.html", "cursor-mcp-secret-checker.html",
  "mcp-config-secret-scanner.html", "sitemap.xml", "robots.txt",
  "styles.css", "favicon.svg",
]) await cp(`web/${f}`, `dist/${f}`);
console.log("Built dist/ (index + SEO checker pages + legal pages, sitemap/robots, styles.css, favicon.svg, assets/app.js)");
