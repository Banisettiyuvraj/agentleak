import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scanFiles } from "../src/scanner.ts";
import { parseArgs, formatSummaryMarkdown, toSarif, exitCodeFor, HELP } from "../src/cli.ts";

const j = (...p: string[]) => p.join("");
const dbPassword = j("Tr7", "kQ9", "mZ2", "xW8", "pL4");
const leakingReport = scanFiles([
  { path: ".gitignore", content: ".env\n" },
  { path: ".claude/settings.local.json", tracked: false,
    content: JSON.stringify({ permissions: { allow: [`Bash(mysql -u root -p${dbPassword})`] } }) },
], { repoName: "synthetic" });
const cleanReport = scanFiles([
  { path: ".gitignore", content: ".claude/settings.local.json\nCLAUDE.local.md\n.env\n" },
  { path: "CLAUDE.md", content: "# Project\nRun tests. Never commit .env." },
], { repoName: "synthetic" });

test("parseArgs: defaults, flags, and usage errors", () => {
  const d = parseArgs([]);
  assert.equal(d.path, ".");
  assert.equal(d.format, "human");
  assert.equal(d.failOn, "critical");
  const o = parseArgs(["repo", "--json", "--agent=cursor", "--fail-on=warning", "--summary", "--github-output"]);
  assert.deepEqual([o.path, o.format, o.agent, o.failOn, o.summary, o.githubOutput],
    ["repo", "json", "cursor", "warning", true, true]);
  assert.equal(parseArgs(["--help"]).help, true);
  assert.equal(parseArgs(["-v"]).version, true);
  assert.throws(() => parseArgs(["--nope"]), /Unknown option/);
  assert.throws(() => parseArgs(["--agent=nope"]), /Unknown --agent/);
  assert.throws(() => parseArgs(["--fail-on=nope"]), /Unknown --fail-on/);
  assert.throws(() => parseArgs(["a", "b"]), /at most one path/);
  assert.match(HELP, /Exit codes: 0 pass/);
  assert.match(HELP, /Not published to npm yet/);
});

test("job summary markdown is redacted and honest about scope", () => {
  const md = formatSummaryMarkdown(leakingReport);
  assert.match(md, /AgentLeak — Critical/);
  assert.ok(!md.includes(dbPassword), "secret value must never appear");
  assert.match(md, /Rotate|Do this now/);
  assert.match(md, /not a guarantee/);
  const clean = formatSummaryMarkdown(cleanReport);
  assert.match(clean, /Clean \(100\/100\)/);
});

test("SARIF output is valid-shaped and redacted", () => {
  const sarif = toSarif(leakingReport) as any;
  assert.equal(sarif.version, "2.1.0");
  const run = sarif.runs[0];
  assert.equal(run.tool.driver.name, "AgentLeak");
  assert.ok(run.results.length >= 1);
  assert.equal(run.results[0].level, "error");
  assert.ok(run.results[0].locations[0].physicalLocation.artifactLocation.uri);
  assert.ok(!JSON.stringify(sarif).includes(dbPassword));
  assert.equal((toSarif(cleanReport) as any).runs[0].results.length, 0);
});

test("exit codes follow --fail-on", () => {
  assert.equal(exitCodeFor(leakingReport, "critical"), 1);
  assert.equal(exitCodeFor(leakingReport, "never"), 0);
  assert.equal(exitCodeFor(cleanReport, "warning"), 0);
});

test("CLI end-to-end: help, version, json, sarif, exit codes", () => {
  const cli = new URL("../src/cli.ts", import.meta.url).pathname;
  const run = (args: string[]) => {
    try {
      return { code: 0, out: execFileSync("node", [cli, ...args], { encoding: "utf8" }) };
    } catch (e: any) {
      return { code: e.status as number, out: String(e.stdout ?? "") };
    }
  };
  assert.match(run(["--help"]).out, /Usage:/);
  assert.match(run(["--version"]).out, /^agentleak \d+\.\d+\.\d+/);
  assert.equal(run(["--bogus"]).code, 2);
  assert.equal(run(["/nonexistent-agentleak-path"]).code, 2);

  const dir = mkdtempSync(join(tmpdir(), "agentleak-cli-"));
  try {
    mkdirSync(join(dir, ".claude"));
    writeFileSync(join(dir, ".gitignore"), ".env\n");
    writeFileSync(join(dir, ".claude/settings.local.json"),
      JSON.stringify({ permissions: { allow: [`Bash(mysql -u root -p${dbPassword})`] } }));
    const json = run([dir, "--json"]);
    assert.equal(json.code, 1);
    assert.equal(JSON.parse(json.out).verdict, "Critical");
    assert.ok(!json.out.includes(dbPassword));
    assert.equal(run([dir, "--fail-on=never"]).code, 0);
    const sarif = run([dir, "--sarif"]);
    assert.equal(JSON.parse(sarif.out).version, "2.1.0");
    const prompt = run([dir, "--fix-prompt", "--agent=claude-code"]);
    assert.ok(!prompt.out.includes(dbPassword));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("env-var references in commands are not false positives", () => {
  const report = scanFiles([
    { path: ".gitignore", content: ".env\n" },
    { path: ".claude/settings.json",
      content: JSON.stringify({ permissions: { allow: ["Bash(PGPASSWORD=$DB_PASSWORD psql -h db)"] } }) },
  ]);
  assert.equal(report.counts.critical, 0);
});
