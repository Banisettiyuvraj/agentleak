// SEO / official-site invariants for the static pages in web/.
// Runs against source files (CI runs tests before build:web).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const BASE = "https://banisettiyuvraj.github.io/agentleak/";
const INDEXABLE = [
  "index.html",
  "claude-code-settings-leak-checker.html",
  "cursor-mcp-secret-checker.html",
  "mcp-config-secret-scanner.html",
  "about.html",
  "contact.html",
  "changelog.html",
  "privacy.html",
  "terms.html",
  "refund.html",
];
const ALL = [...INDEXABLE, "404.html"];
const read = (f: string) => readFileSync(new URL(`../web/${f}`, import.meta.url), "utf8");
const urlFor = (f: string) => (f === "index.html" ? BASE : BASE + f);
const words = (html: string) =>
  html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;

test("every page: unique title/description <=160, canonical, robots, OG/Twitter", () => {
  const titles = new Set<string>(), descs = new Set<string>();
  for (const f of ALL) {
    const h = read(f);
    const title = h.match(/<title>([^<]+)<\/title>/)?.[1] ?? "";
    const desc = h.match(/<meta name="description" content="([^"]+)"/)?.[1] ?? "";
    assert.ok(title.length > 10 && title.length <= 70, `${f} title: ${title}`);
    assert.ok(desc.length > 50 && desc.length <= 160, `${f} desc ${desc.length} chars`);
    assert.ok(!titles.has(title), `${f} duplicate title`); titles.add(title);
    assert.ok(!descs.has(desc), `${f} duplicate description`); descs.add(desc);
    assert.match(h, /<meta property="og:image" content="https:[^"]*og-image\.png">/, f);
    assert.match(h, /<meta name="twitter:card" content="summary_large_image">/, f);
    assert.match(h, /<link rel="manifest" href="[^"]*manifest\.webmanifest">/, f);
    assert.match(h, /favicon\.svg\?v=/, `${f} favicon cache-bust`);
    if (f === "404.html") {
      assert.match(h, /<meta name="robots" content="noindex, follow">/, "404 noindex");
    } else {
      assert.ok(h.includes(`<link rel="canonical" href="${urlFor(f)}">`), `${f} canonical`);
      assert.match(h, /<meta name="robots" content="index, follow/, f);
    }
  }
});

test("JSON-LD parses, has expected types, no fake ratings", () => {
  for (const f of INDEXABLE) {
    const blocks = [...read(f).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.equal(blocks.length, 1, f);
    const data = JSON.parse(blocks[0][1]);
    const types = (data["@graph"] ?? []).map((n: any) => n["@type"]);
    assert.ok(!JSON.stringify(data).includes("aggregateRating"), `${f} no fake ratings`);
    if (f === "index.html") assert.deepEqual(types, ["WebSite", "SoftwareApplication", "FAQPage"]);
    else if (f.includes("checker") || f.includes("scanner"))
      assert.deepEqual(types, ["SoftwareApplication", "BreadcrumbList", "FAQPage"], f);
    else assert.deepEqual(types, ["WebPage", "BreadcrumbList"], f);
  }
});

test("one h1 per page; checker pages have 300+ words and internal links", () => {
  for (const f of ALL) {
    const h = read(f);
    assert.equal((h.match(/<h1[\s>]/g) ?? []).length, 1, `${f} exactly one h1`);
    assert.match(h, /class="footer-grid"/, `${f} unified footer`);
    assert.match(h, /data-theme-toggle/, `${f} theme toggle`);
    assert.match(h, /class="brand-mark"[^>]*viewBox="0 0 64 64"/, `${f} inline logo mark`);
  }
  for (const f of INDEXABLE.filter((x) => x.includes("checker") || x.includes("scanner"))) {
    const h = read(f);
    assert.ok(words(h) >= 500, `${f} words=${words(h)}`);
    assert.match(h, /Common leak examples/, f);
    assert.match(h, /How to fix a leaked secret/, f);
    assert.match(h, /Frequently asked questions/, f);
  }
});

test("sitemap lists exactly the indexable pages; robots + llms present", () => {
  const sm = read("sitemap.xml");
  const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(locs.sort(), INDEXABLE.map(urlFor).sort());
  assert.match(sm, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
  assert.ok(!sm.includes("404"), "404 not in sitemap");
  const robots = read("robots.txt");
  assert.ok(robots.includes(`Sitemap: ${BASE}sitemap.xml`));
  const llms = read("llms.txt");
  assert.match(llms, /^# AgentLeak/);
  assert.ok(llms.includes(BASE + "claude-code-settings-leak-checker.html"));
});

test("one logo mark: favicon, header SVG and icon generators agree", () => {
  const fav = read("favicon.svg");
  for (const token of ['fill="#FF5A3C"', 'stroke="#FAF6EE"', 'fill="#14181D"', 'rx="14"'])
    assert.ok(fav.includes(token), `favicon ${token}`);
  const idx = read("index.html");
  for (const token of ['fill="#FF5A3C"', 'stroke="#FAF6EE"', 'fill="#14181D"'])
    assert.ok(idx.includes(token), `header mark ${token}`);
  const gen = readFileSync(new URL("../scripts/make-web-images.mjs", import.meta.url), "utf8");
  assert.ok(gen.includes("[255, 90, 60"), "generated icons coral");
  assert.ok(gen.includes("[250, 246, 238"), "generated icons cream ring");
  // PNGs are build-generated into dist/ by build:web, never committed:
  const build = readFileSync(new URL("../scripts/build-web.mjs", import.meta.url), "utf8");
  assert.ok(build.includes("generateWebImages"), "build:web generates PNGs");
  for (const f of ["og-image.png", "icon-192.png", "icon-512.png", "apple-touch-icon.png"])
    assert.ok(!existsSync(new URL(`../web/${f}`, import.meta.url)), `${f} not committed in web/`);
  assert.ok(existsSync(new URL("../web/manifest.webmanifest", import.meta.url)), "manifest exists");
  assert.match(read("index.html"), /rel="apple-touch-icon" sizes="180x180" href="apple-touch-icon\.png/, "apple-touch-icon link");
  const manifest = JSON.parse(read("manifest.webmanifest"));
  assert.equal(manifest.short_name, "AgentLeak");
});
