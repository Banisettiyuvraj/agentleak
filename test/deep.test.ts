import test from "node:test";
import assert from "node:assert/strict";
import { scanFiles } from "../src/scanner.ts";
import {
  mergeObservations,
  selectHistoricalCommits,
  forkTargetFiles,
  deepScore,
  runDeepScan,
  type Observation,
} from "../web/deep.ts";
import {
  addToWatchlist,
  loadWatchlist,
  diffWatchEntry,
  updateWatchEntry,
  setClientLabel,
  loadClientLabels,
  buildPortfolio,
  portfolioCsv,
  whiteLabelHtml,
} from "../web/portfolio.ts";
import { saveReportToLibrary, loadSavedReports, type StorageLike } from "../web/closure.ts";

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  dump(): string {
    return [...this.map.values()].join("\n");
  }
}

// Synthetic only, assembled by concatenation (same rule as corpus tests).
const fakeStripe = ["sk", "live", "SyntheticSlice6Value123456"].join("_");
const leaking = [
  {
    path: ".claude/settings.local.json",
    content: JSON.stringify({
      permissions: { allow: [`Bash(curl -H "Authorization: Bearer ${fakeStripe}")`] },
    }),
  },
  { path: ".gitignore", content: ".env\n.claude/settings.local.json\nCLAUDE.local.md\n" },
];
const clean = [
  { path: ".claude/settings.json", content: JSON.stringify({ permissions: { allow: ["Bash(npm test)"] } }) },
  { path: ".gitignore", content: ".env\n.claude/settings.local.json\nCLAUDE.local.md\n" },
];

test("timeline merge: still-present vs removed-but-in-history vs fork copy", () => {
  const report = scanFiles(leaking, { repoName: "owner/repo" });
  const secret = report.findings.find((f) => f.severity === "critical")!;
  assert.ok(secret);

  const historyOnly: Observation[] = [
    { finding: secret, source: "history", commitSha: "aaa1111", commitDate: "2026-01-01T00:00:00Z" },
    { finding: secret, source: "history", commitSha: "bbb2222", commitDate: "2026-03-01T00:00:00Z" },
    { finding: secret, source: "fork", fork: "someone/repo" },
  ];
  const merged = mergeObservations("owner/repo", historyOnly, "2026-04-01T00:00:00Z");
  const entry = merged.findings.find((f) => f.finding.ruleId === secret.ruleId)!;
  assert.equal(entry.exposure.status, "removed-but-in-history");
  assert.equal(entry.exposure.firstSeen, "2026-01-01T00:00:00Z");
  assert.equal(entry.exposure.daysExposed, 90);
  assert.deepEqual(entry.exposure.forks, ["someone/repo"]);
  assert.equal(merged.oldestExposureDays, 90);
  assert.ok(merged.timeline.some((t) => t.kind === "first-seen"));
  assert.ok(merged.timeline.some((t) => t.kind === "removed-but-in-history"));
  assert.ok(merged.timeline.some((t) => t.kind === "fork-copy"));
  assert.ok(!JSON.stringify(merged).includes(fakeStripe), "merged timeline must not contain secret");

  const stillThere = mergeObservations(
    "owner/repo",
    [{ finding: secret, source: "current" }, ...historyOnly],
    "2026-04-01T00:00:00Z",
  );
  assert.equal(
    stillThere.findings.find((f) => f.finding.ruleId === secret.ruleId)!.exposure.status,
    "still-present",
  );
  // Deep score: history-only critical −20, fork copy −5.
  assert.equal(deepScore(100, merged.findings), 75);
  assert.equal(deepScore(10, merged.findings), 0);
});

test("historical commit selection bounds the window within cap", () => {
  const commits = Array.from({ length: 30 }, (_, i) => ({
    sha: `sha${i}`,
    date: `2026-01-${String(i + 1).padStart(2, "0")}T00:00:00Z`,
  }));
  const picked = selectHistoricalCommits(commits, 5);
  assert.equal(picked.length, 5);
  assert.equal(picked[0].sha, "sha0", "oldest kept");
  assert.equal(picked.at(-1)!.sha, "sha29", "newest kept");
  assert.equal(selectHistoricalCommits(commits, 50).length, 30);
});

test("fork presence logic picks only target agent files", () => {
  const targets = forkTargetFiles([
    { path: "src/index.ts", type: "blob", size: 10 },
    { path: ".claude/settings.local.json", type: "blob", size: 10 },
    { path: ".mcp.json", type: "blob", size: 10 },
    { path: "CLAUDE.md", type: "blob", size: 999_999 },
    { path: ".cursor/rules", type: "tree" },
  ]);
  assert.deepEqual(targets, [".claude/settings.local.json", ".mcp.json"]);
});

test("runDeepScan mocked: history-only leak + fork copy, caps and notes honest", async () => {
  const settings = leaking[0].content;
  const routes: Array<[string, string]> = [
    // Order matters: most specific first.
    ["/forks?", JSON.stringify([{ full_name: "someone/repo", default_branch: "main" }])],
    ["/repos/someone/repo/git/trees", JSON.stringify({ tree: [{ path: ".claude/settings.local.json", type: "blob", size: settings.length }] })],
    ["/commits?", JSON.stringify([
      { sha: "newsha", commit: { author: { date: "2026-03-01T00:00:00Z" } } },
      { sha: "oldsha", commit: { author: { date: "2026-01-01T00:00:00Z" } } },
    ])],
    ["/git/trees/", JSON.stringify({ truncated: false, tree: [{ path: "src/app.ts", type: "blob", size: 5 }] })],
    ["raw.githubusercontent.com/someone/repo", settings],
    ["raw.githubusercontent.com/owner/repo/oldsha", settings],
    ["raw.githubusercontent.com/owner/repo/newsha", settings],
    ["/repos/owner/repo", JSON.stringify({ default_branch: "main", forks_count: 1 })],
  ];
  const fetchFn = (async (url: string) => {
    const hit = routes.find(([k]) => String(url).includes(k));
    if (!hit) return new Response("{}", { status: 404 });
    return new Response(hit[1], { status: 200 });
  }) as typeof fetch;

  const result = await runDeepScan({ owner: "owner", repo: "repo" }, fetchFn, {
    now: () => "2026-04-01T00:00:00Z",
  });
  assert.equal(result.branch, "main");
  assert.ok(result.historyFilesScanned >= 2);
  assert.equal(result.forksChecked, 1);
  assert.equal(result.forksWithTargetFiles.length, 1);
  const critical = result.findings.find((f) => f.finding.severity === "critical")!;
  assert.ok(critical, "history leak found");
  assert.equal(critical.exposure.status, "removed-but-in-history");
  assert.deepEqual(critical.exposure.forks, ["someone/repo"]);
  assert.equal(result.oldestExposureDays, 90);
  assert.ok(result.deepScore < result.currentScore);
  assert.ok(result.notes.some((n) => /60 API calls/.test(n)), "rate-limit honesty note");
  assert.ok(!JSON.stringify(result).includes(fakeStripe), "deep result must not contain secret");
});

test("watchlist diff alerts on new criticals, improvement and no change", () => {
  const storage = new MemoryStorage();
  const cleanReport = scanFiles(clean, { repoName: "owner/repo" });
  const leakReport = scanFiles(leaking, { repoName: "owner/repo" });

  addToWatchlist(storage, "owner/repo", { report: cleanReport, now: "2026-01-01T00:00:00Z" });
  let entry = loadWatchlist(storage)[0];
  assert.equal(entry.lastVerdict, cleanReport.verdict);

  const worse = diffWatchEntry(entry, leakReport);
  assert.ok(worse.some((a) => a.level === "critical" && /New critical/.test(a.message)));

  updateWatchEntry(storage, "owner/repo", leakReport, "2026-01-08T00:00:00Z");
  entry = loadWatchlist(storage)[0];
  const better = diffWatchEntry(entry, cleanReport);
  assert.ok(better.some((a) => a.level === "good"));
  const same = diffWatchEntry(entry, leakReport);
  assert.ok(same.some((a) => /No change/.test(a.message)));
  assert.ok(!storage.dump().includes(fakeStripe), "watchlist storage must not contain secret");
});

test("agency portfolio groups by client worst-first; CSV/HTML exports redacted", () => {
  const storage = new MemoryStorage();
  saveReportToLibrary(storage, "acme/app", scanFiles(leaking, { repoName: "acme/app", scannedAt: "2026-01-02T00:00:00Z" }));
  saveReportToLibrary(storage, "acme/site", scanFiles(clean, { repoName: "acme/site", scannedAt: "2026-01-02T00:00:00Z" }));
  saveReportToLibrary(storage, "globex/api", scanFiles(clean, { repoName: "globex/api", scannedAt: "2026-01-03T00:00:00Z" }));
  setClientLabel(storage, "acme/app", "Acme, Inc.");
  setClientLabel(storage, "acme/site", "Acme, Inc.");
  addToWatchlist(storage, "globex/api", { client: "Globex" });
  addToWatchlist(storage, "newco/repo", { client: "NewCo" });

  const portfolio = buildPortfolio(loadSavedReports(storage), loadClientLabels(storage), loadWatchlist(storage));
  assert.equal(portfolio.totalRepos, 4);
  assert.equal(portfolio.repos[0].repo, "acme/app", "worst repo first");
  assert.equal(portfolio.groups[0].client, "Acme, Inc.", "client with criticals first");
  assert.ok(portfolio.totalCritical >= 1);
  const newco = portfolio.repos.find((r) => r.repo === "newco/repo")!;
  assert.equal(newco.client, "NewCo");
  assert.equal(newco.score, undefined, "watchlist-only repo honestly unscanned");

  const csv = portfolioCsv(portfolio);
  assert.match(csv, /"Acme, Inc\."/, "CSV quoting for comma in client name");
  assert.match(csv, /acme\/app/);
  assert.ok(!csv.includes(fakeStripe), "CSV must not contain secret");

  const html = whiteLabelHtml(portfolio, { agencyName: "Yuvii <Agency>", generatedAt: "2026-01-04T00:00:00Z" });
  assert.match(html, /Yuvii &lt;Agency&gt;/, "agency name escaped");
  assert.match(html, /Acme, Inc\./);
  assert.match(html, /Lifetime members will be able to remove this credit/);
  assert.ok(!html.includes(fakeStripe), "white-label HTML must not contain secret");
});
