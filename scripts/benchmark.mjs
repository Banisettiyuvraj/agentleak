// AgentLeak benchmark harness (Slice 7).
// Runs AgentLeak on a synthetic corpus of agent-file leaks + clean look-alikes.
// If gitleaks / trufflehog binaries are installed, runs them on the same
// files; if absent, says so honestly and reports no competitor numbers.
// Usage: node scripts/benchmark.mjs [--json] [--md] [--out=<file>]
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { scanFiles } from "../src/scanner.ts";

// Fake secrets built by concatenation: no literal realistic secret in repo.
const j = (...p) => p.join("");
const rnd = "Q7xK2mP9vL4nR8wT3yB6zH5c";
const dbPassword = j("Tr7", "kQ9", "mZ2", "xW8", "pL4");
const gitignore = { path: ".gitignore", content: ".claude/settings.local.json\nCLAUDE.local.md\n.env\n" };

const leaking = [
  { name: "mysql password in approved Claude command", command: true,
    files: [gitignore, { path: ".claude/settings.local.json", tracked: false,
      content: JSON.stringify({ permissions: { allow: [`Bash(mysql -u root -p${dbPassword} -e "select 1")`] } }) }] },
  { name: "PGPASSWORD in approved command", command: true,
    files: [gitignore, { path: ".claude/settings.json",
      content: JSON.stringify({ permissions: { allow: [`Bash(PGPASSWORD=${dbPassword} psql -h db -U app)`] } }) }] },
  { name: "postgres DSN password in CLAUDE.md", command: true,
    files: [gitignore, { path: "CLAUDE.md", content: `DB: postgres://app:${dbPassword}@db.example.internal:5432/prod` }] },
  { name: "curl basic-auth password in command", command: true,
    files: [gitignore, { path: ".claude/settings.json",
      content: JSON.stringify({ permissions: { allow: [`Bash(curl -u admin:${dbPassword} https://api.example.internal/x)`] } }) }] },
  { name: "Stripe live key in MCP env", command: false,
    files: [gitignore, { path: ".mcp.json",
      content: JSON.stringify({ mcpServers: { pay: { command: "node", args: ["s.js"], env: { STRIPE_KEY: j("sk", "_live_", rnd) } } } }) }] },
  { name: "AWS key in AGENTS.md", command: false,
    files: [gitignore, { path: "AGENTS.md", content: `Use access key ${j("AK", "IA", "7Q2XK9M4P8R5T3W6")} for deploys.` }] },
  { name: "GitHub token in .env", command: false,
    files: [gitignore, { path: ".env", tracked: false, content: `GITHUB_TOKEN=${j("gh", "p_", rnd, rnd)}\n` }] },
  { name: "Anthropic key in Gemini settings", command: false,
    files: [gitignore, { path: ".gemini/settings.json",
      content: JSON.stringify({ env: { ANTHROPIC_API_KEY: j("sk", "-ant-", rnd, rnd) } }) }] },
];
const clean = [
  { name: "placeholder env example", files: [gitignore,
    { path: ".mcp.json", content: JSON.stringify({ mcpServers: { x: { command: "node", env: { API_KEY: "your-api-key-here" } } } }) }] },
  { name: "env var reference in command", files: [gitignore,
    { path: ".claude/settings.json", content: JSON.stringify({ permissions: { allow: ["Bash(PGPASSWORD=$DB_PASSWORD psql -h db)"] } }) }] },
  { name: "plain instructions, no secrets", files: [gitignore,
    { path: "CLAUDE.md", content: "# Project\nRun npm test before committing. Never commit .env files." }] },
  { name: "pinned MCP server, no env secrets", files: [gitignore,
    { path: ".cursor/mcp.json", content: JSON.stringify({ mcpServers: { docs: { command: "npx", args: ["-y", "docs-mcp@1.2.3"] } } }) }] },
];

function writeCase(root, files) {
  for (const f of files) {
    const full = join(root, f.path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, f.content);
  }
}
function hasBinary(name) {
  return spawnSync(name, ["--version"], { encoding: "utf8", timeout: 15000 }).error === undefined;
}
function gitleaksDetects(dir) {
  const report = join(dir, "..", "gitleaks-report.json");
  spawnSync("gitleaks", ["detect", "--no-git", "--source", dir, "--report-format", "json",
    "--report-path", report, "--exit-code", "0"], { encoding: "utf8", timeout: 60000 });
  if (!existsSync(report)) return null;
  try { return JSON.parse(readFileSync(report, "utf8")).length > 0; } catch { return null; }
}
function trufflehogDetects(dir) {
  const r = spawnSync("trufflehog", ["filesystem", dir, "--json", "--no-update"],
    { encoding: "utf8", timeout: 60000 });
  if (r.error) return null;
  return (r.stdout || "").split("\n").some((l) => l.trim().startsWith("{"));
}

const tools = { gitleaks: hasBinary("gitleaks"), trufflehog: hasBinary("trufflehog") };
const tmp = mkdtempSync(join(tmpdir(), "agentleak-bench-"));
const rows = [];
try {
  for (const [kind, cases] of [["leaking", leaking], ["clean", clean]]) {
    cases.forEach((c, i) => {
      const dir = join(tmp, `${kind}-${i}`);
      mkdirSync(dir, { recursive: true });
      writeCase(dir, c.files);
      const report = scanFiles(c.files, { repoName: c.name });
      rows.push({
        name: c.name, kind, commandEmbedded: !!c.command,
        agentleak: report.counts.critical > 0,
        gitleaks: tools.gitleaks ? gitleaksDetects(dir) : null,
        trufflehog: tools.trufflehog ? trufflehogDetects(dir) : null,
      });
    });
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

function stats(tool, subset = rows) {
  const leak = subset.filter((r) => r.kind === "leaking" && r[tool] !== null);
  const cl = subset.filter((r) => r.kind === "clean" && r[tool] !== null);
  if (!leak.length && !cl.length) return null;
  return {
    recall: `${leak.filter((r) => r[tool]).length}/${leak.length}`,
    falseAlarms: `${cl.filter((r) => r[tool]).length}/${cl.length}`,
  };
}
const result = {
  date: new Date().toISOString().slice(0, 10),
  corpus: { leaking: leaking.length, clean: clean.length, note: "Synthetic, self-authored. A floor check, not real-world proof." },
  toolsPresent: tools,
  overall: { agentleak: stats("agentleak"), gitleaks: stats("gitleaks"), trufflehog: stats("trufflehog") },
  commandEmbedded: {
    agentleak: stats("agentleak", rows.filter((r) => r.commandEmbedded)),
    gitleaks: stats("gitleaks", rows.filter((r) => r.commandEmbedded)),
    trufflehog: stats("trufflehog", rows.filter((r) => r.commandEmbedded)),
  },
  rows,
};

function toMarkdown(r) {
  const cell = (s) => (s ? `${s.recall} found · ${s.falseAlarms} false alarms` : "not installed — not run");
  const cmd = (s) => (s ? `${s.recall} found` : "not installed — not run");
  return [
    `## Benchmark (${r.date})`, "",
    `Synthetic corpus: ${r.corpus.leaking} leaking + ${r.corpus.clean} clean agent-file cases. ${r.corpus.note}`, "",
    "| Tool | All leaking cases | Command-embedded passwords |",
    "| --- | --- | --- |",
    `| AgentLeak | ${cell(r.overall.agentleak)} | ${cmd(r.commandEmbedded.agentleak)} |`,
    `| Gitleaks | ${cell(r.overall.gitleaks)} | ${cmd(r.commandEmbedded.gitleaks)} |`,
    `| TruffleHog | ${cell(r.overall.trufflehog)} | ${cmd(r.commandEmbedded.trufflehog)} |`,
    "",
    ...(!r.toolsPresent.gitleaks || !r.toolsPresent.trufflehog
      ? ["Competitor binaries not present in this environment were **not run**; no competitor numbers are claimed. Install them and re-run `node scripts/benchmark.mjs` to compare on the same corpus.", ""]
      : []),
  ].join("\n");
}

const args = process.argv.slice(2);
const out = args.find((a) => a.startsWith("--out="))?.slice(6);
const text = args.includes("--json") ? JSON.stringify(result, null, 2) : toMarkdown(result);
if (out) writeFileSync(out, text + "\n");
console.log(text);
