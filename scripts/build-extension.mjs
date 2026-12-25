// Build the Chrome extension into dist-extension/ (load unpacked) and,
// when a `zip` binary is available, agentleak-extension.zip for the store.
import { build } from "esbuild";
import { cp, mkdir, rm, readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

// Validate manifest before bundling.
const manifest = JSON.parse(await readFile("extension/manifest.json", "utf8"));
if (manifest.manifest_version !== 3) throw new Error("manifest_version must be 3");
const hosts = manifest.host_permissions ?? [];
if (hosts.some((h) => h.includes("*://*") || h === "<all_urls>")) {
  throw new Error("Broad host permissions are not allowed (PRD section 11).");
}

await rm("dist-extension", { recursive: true, force: true });
await mkdir("dist-extension/icons", { recursive: true });

for (const entry of ["content", "background", "panel"]) {
  await build({
    entryPoints: [`extension/src/${entry}.ts`],
    bundle: true,
    minify: true,
    format: "iife",
    target: ["es2022"],
    outfile: `dist-extension/${entry}.js`,
  });
}
await cp("extension/manifest.json", "dist-extension/manifest.json");
await cp("extension/panel.html", "dist-extension/panel.html");
await cp("extension/panel.css", "dist-extension/panel.css");
for (const size of [16, 32, 48, 128]) {
  await cp(`extension/icons/icon${size}.png`, `dist-extension/icons/icon${size}.png`);
}
console.log("Built dist-extension/ (manifest, content/background/panel, icons)");

const zip = spawnSync("zip", ["-r", "-q", "../agentleak-extension.zip", "."],
  { cwd: "dist-extension", stdio: "inherit" });
if (zip.status === 0) console.log("Zipped agentleak-extension.zip");
else console.log("zip binary not available — dist-extension/ folder is ready to load unpacked.");
