// Build the static Slice 1 site into dist/ (GitHub Pages ready).
import { build } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";
import { generateWebImages } from "./make-web-images.mjs";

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
  "about.html", "contact.html", "changelog.html", "404.html",
  "claude-code-settings-leak-checker.html", "cursor-mcp-secret-checker.html",
  "mcp-config-secret-scanner.html", "sitemap.xml", "robots.txt", "llms.txt",
  "manifest.webmanifest", "styles.css", "favicon.svg",
]) await cp(`web/${f}`, `dist/${f}`);

// PNG assets are build-generated (pure Node), never committed binaries:
// og-image.png, icon-192.png, icon-512.png, apple-touch-icon.png.
await generateWebImages("dist");
console.log("Built dist/ (index + checkers + legal + about/contact/changelog/404, sitemap/robots/llms, manifest, styles, favicon/icons/og-image, assets/app.js)");
