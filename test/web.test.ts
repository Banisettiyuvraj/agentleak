// Slice 1 web logic tests: URL parsing, tree filtering, mocked GitHub fetch.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRepoInput, selectTargetFiles, fetchRepoAgentFiles, ScanError } from "../web/github.ts";
import { scanFiles } from "../src/scanner.ts";

test("parseRepoInput accepts owner/repo and URLs", () => {
  assert.deepEqual(parseRepoInput("Banisettiyuvraj/agentleak"), { owner: "Banisettiyuvraj", repo: "agentleak", branch: undefined });
  assert.deepEqual(parseRepoInput("https://github.com/Banisettiyuvraj/agentleak"), { owner: "Banisettiyuvraj", repo: "agentleak", branch: undefined });
  assert.deepEqual(parseRepoInput("https://github.com/a/b.git"), { owner: "a", repo: "b", branch: undefined });
  assert.deepEqual(parseRepoInput("github.com/a/b/tree/dev"), { owner: "a", repo: "b", branch: "dev" });
});

test("parseRepoInput rejects junk in simple English", () => {
  for (const bad of ["", "hello", "https://gitlab.com/a/b", "https://github.com/onlyowner"]) {
    assert.throws(() => parseRepoInput(bad), (e: unknown) => e instanceof ScanError && e.kind === "invalid-url");
  }
});

test("selectTargetFiles keeps agent files, drops the rest and oversized", () => {
  const { selected, skippedLarge } = selectTargetFiles([
    { path: "src/index.ts", type: "blob", size: 100 },
    { path: ".claude/settings.local.json", type: "blob", size: 100 },
    { path: "CLAUDE.md", type: "blob", size: 999_999 },
    { path: ".cursor/rules", type: "tree" },
    { path: ".gitignore", type: "blob", size: 50 },
  ]);
  assert.deepEqual(selected.map((s) => s.path), [".claude/settings.local.json", ".gitignore"]);
  assert.equal(skippedLarge, 1);
});

function fakeFetch(routes: Record<string, { status?: number; body: string }>): typeof fetch {
  return (async (url: string) => {
    const hit = Object.entries(routes).find(([k]) => String(url).includes(k));
    if (!hit) return new Response("nope", { status: 404 });
    return new Response(hit[1].body, { status: hit[1].status ?? 200 });
  }) as typeof fetch;
}

test("fetchRepoAgentFiles + scan finds a planted command password (mocked)", async () => {
  const pw = "Fake" + "Pass" + "12345";
  const settings = JSON.stringify({ permissions: { allow: [`Bash(mysql -u root -p${pw})`] } });
  const fetchFn = fakeFetch({
    "api.github.com/repos/a/b/git/trees": {
      body: JSON.stringify({ truncated: false, tree: [
        { path: ".claude/settings.local.json", type: "blob", size: settings.length },
        { path: "src/app.ts", type: "blob", size: 10 },
      ] }),
    },
    "api.github.com/repos/a/b": { body: JSON.stringify({ default_branch: "main" }) },
    "raw.githubusercontent.com": { body: settings },
  });
  const result = await fetchRepoAgentFiles({ owner: "a", repo: "b" }, fetchFn);
  assert.equal(result.files.length, 1);
  const report = scanFiles(result.files, { repoName: "a/b" });
  assert.ok(report.counts.critical >= 1, "command password must be critical");
  assert.ok(!JSON.stringify(report).includes(pw), "report must never contain the secret value");
});

test("404 and rate-limit become friendly ScanErrors", async () => {
  await assert.rejects(
    fetchRepoAgentFiles({ owner: "a", repo: "missing" }, fakeFetch({})),
    (e: unknown) => e instanceof ScanError && e.kind === "not-found",
  );
  await assert.rejects(
    fetchRepoAgentFiles({ owner: "a", repo: "b" }, fakeFetch({ "api.github.com": { status: 403, body: "{}" } })),
    (e: unknown) => e instanceof ScanError && e.kind === "rate-limited",
  );
});
