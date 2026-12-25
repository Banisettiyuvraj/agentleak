#!/usr/bin/env node
// AgentLeak CLI (Slice 7): scan a folder's AI-agent files locally.
// Zero network calls. Findings are redacted; secret values never printed.
// Exit codes: 0 = pass, 1 = findings at/above --fail-on threshold,
//             2 = usage or scan error.
import { appendFileSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { scanFiles, generateFixPrompt, isTargetFile } from "./scanner.ts";
import type { AgentKind, ScanFile, ScanReport } from "./scanner.ts";

export const CLI_VERSION = "0.8.0";

export const HELP = `AgentLeak — check your repo for secrets your AI coding agent leaked.

Usage:
  agentleak [path] [options]        Scan a folder (default: current folder)
  node src/cli.ts [path] [options]  Same, from a clone of the repo

Options:
  --json                 Print the full redacted report as JSON
  --sarif                Print SARIF 2.1.0 (for GitHub code scanning upload)
  --fix-prompt           Print a ready fix prompt for your AI CLI instead
  --agent=<kind>         claude-code | cursor | codex | gemini-cli | copilot | generic
  --fail-on=<level>      critical (default) | warning | never
  --output=<file>        Write output to a file instead of stdout
  --summary              Also append a markdown summary to $GITHUB_STEP_SUMMARY
  --github-output        Also write score/verdict/counts to $GITHUB_OUTPUT
  -h, --help             Show this help
  -v, --version          Show version

Exit codes: 0 pass · 1 findings at/above --fail-on · 2 usage/scan error.
Secret values are never printed — findings carry redacted evidence only.
Not published to npm yet; run from a clone or via the GitHub Action.`;

export interface CliOptions {
  path: string;
  format: "human" | "json" | "sarif" | "fix-prompt";
  agent: AgentKind;
  failOn: "critical" | "warning" | "never";
  output?: string;
  summary: boolean;
  githubOutput: boolean;
  help: boolean;
  version: boolean;
}

const AGENTS = new Set(["claude-code", "cursor", "codex", "gemini-cli", "copilot", "generic"]);

export function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {
    path: ".", format: "human", agent: "generic", failOn: "critical",
    summary: false, githubOutput: false, help: false, version: false,
  };
  let positional = 0;
  for (const arg of argv) {
    if (arg === "-h" || arg === "--help") opts.help = true;
    else if (arg === "-v" || arg === "--version") opts.version = true;
    else if (arg === "--json") opts.format = "json";
    else if (arg === "--sarif") opts.format = "sarif";
    else if (arg === "--fix-prompt") opts.format = "fix-prompt";
    else if (arg === "--summary") opts.summary = true;
    else if (arg === "--github-output") opts.githubOutput = true;
    else if (arg.startsWith("--agent=")) {
      const v = arg.slice("--agent=".length);
      if (!AGENTS.has(v)) throw new Error(`Unknown --agent=${v}. Use one of: ${[...AGENTS].join(", ")}`);
      opts.agent = v as AgentKind;
    } else if (arg.startsWith("--fail-on=")) {
      const v = arg.slice("--fail-on=".length);
      if (v !== "critical" && v !== "warning" && v !== "never")
        throw new Error(`Unknown --fail-on=${v}. Use critical, warning, or never.`);
      opts.failOn = v;
    } else if (arg.startsWith("--output=")) {
      opts.output = arg.slice("--output=".length);
      if (!opts.output) throw new Error("--output needs a file path.");
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}. Run with --help.`);
    } else {
      if (++positional > 1) throw new Error("Give at most one path to scan.");
      opts.path = arg;
    }
  }
  return opts;
}

const SKIP = new Set(["node_modules", ".git", "dist", "dist-extension", "build", ".next", "coverage"]);

export function collectFiles(root: string): ScanFile[] {
  const files: ScanFile[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      if (SKIP.has(entry)) continue;
      const full = join(dir, entry);
      const rel = relative(root, full).replace(/\\/g, "/");
      const st = statSync(full);
      if (st.isDirectory()) walk(full);
      else if (isTargetFile(rel) && st.size <= 512 * 1024)
        files.push({ path: rel, content: readFileSync(full, "utf8") });
    }
  };
  walk(root);
  return files;
}

export function exitCodeFor(report: ScanReport, failOn: CliOptions["failOn"]): number {
  if (failOn === "never") return 0;
  if (report.counts.critical > 0) return 1;
  if (failOn === "warning" && report.counts.warning > 0) return 1;
  return 0;
}

export function formatHuman(report: ScanReport): string {
  const lines = [
    `AgentLeak: ${report.verdict} — score ${report.score}/100 · ${report.filesScanned} agent file(s) scanned`,
    `${report.counts.critical} critical · ${report.counts.warning} warning · ${report.counts.info} info`,
    "",
    report.summary.whatHappened,
    report.summary.howBad,
    report.summary.doThisNow,
  ];
  for (const f of report.findings) {
    lines.push("", `[${f.severity.toUpperCase()}] ${f.title}`,
      `  ${f.file}${f.line ? `:${f.line}` : ""}${f.redacted ? ` · ${f.redacted}` : ""}`,
      `  Unlocks: ${f.unlocks}`);
  }
  lines.push("", "Scope: AI-agent files in this folder only (no git history/forks).",
    "Secret values are never printed. Rotate leaked secrets first — deleting the file is not enough.");
  return lines.join("\n");
}

/** Redacted markdown for GitHub job summaries / PR comments. */
export function formatSummaryMarkdown(report: ScanReport): string {
  const icon = report.verdict === "Critical" ? "🔴" : report.verdict === "Warning" ? "🟡" : "🟢";
  const lines = [
    `## ${icon} AgentLeak — ${report.verdict} (${report.score}/100)`,
    "",
    `Scanned ${report.filesScanned} AI-agent file(s): **${report.counts.critical} critical**, ${report.counts.warning} warning, ${report.counts.info} info.`,
    "",
    report.summary.whatHappened,
    "",
  ];
  if (report.findings.length) {
    lines.push("| Severity | Finding | File | Evidence (redacted) |", "| --- | --- | --- | --- |");
    for (const f of report.findings)
      lines.push(`| ${f.severity} | ${f.title.replace(/\|/g, "\\|")} | \`${f.file}${f.line ? `:${f.line}` : ""}\` | ${f.redacted ?? "—"} |`);
    lines.push("", "**Do this now:** " + report.summary.doThisNow,
      "", "Run `agentleak --fix-prompt` locally for a ready fix prompt for your AI CLI.");
  }
  lines.push("", "_Scope: agent files in the checked-out workspace (no git history/forks). Secret values are never printed or stored. A clean result is not a guarantee of safety._");
  return lines.join("\n");
}

export function toSarif(report: ScanReport): object {
  const rules = [...new Map(report.findings.map((f) => [f.ruleId, f])).values()].map((f) => ({
    id: f.ruleId,
    name: f.type.replace(/[^A-Za-z0-9]/g, ""),
    shortDescription: { text: f.title },
    fullDescription: { text: f.unlocks },
    defaultConfiguration: { level: f.severity === "critical" ? "error" : f.severity === "warning" ? "warning" : "note" },
  }));
  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [{
      tool: { driver: { name: "AgentLeak", version: CLI_VERSION, informationUri: "https://github.com/Banisettiyuvraj/agentleak", rules } },
      results: report.findings.map((f) => ({
        ruleId: f.ruleId,
        level: f.severity === "critical" ? "error" : f.severity === "warning" ? "warning" : "note",
        message: { text: `${f.title}. ${f.unlocks} Evidence: ${f.redacted ?? "n/a"} (redacted).` },
        locations: [{ physicalLocation: {
          artifactLocation: { uri: f.file },
          ...(f.line ? { region: { startLine: f.line } } : {}),
        } }],
      })),
    }],
  };
}

function main(): void {
  let opts: CliOptions;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`agentleak: ${(err as Error).message}`);
    process.exit(2);
  }
  if (opts.help) { console.log(HELP); return; }
  if (opts.version) { console.log(`agentleak ${CLI_VERSION}`); return; }
  const root = resolve(opts.path);
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    console.error(`agentleak: not a folder: ${opts.path}`);
    process.exit(2);
  }
  let report: ScanReport;
  try {
    report = scanFiles(collectFiles(root), { repoName: opts.path });
  } catch (err) {
    console.error(`agentleak: scan failed: ${(err as Error).message}`);
    process.exit(2);
  }
  const out =
    opts.format === "json" ? JSON.stringify(report, null, 2)
    : opts.format === "sarif" ? JSON.stringify(toSarif(report), null, 2)
    : opts.format === "fix-prompt" ? generateFixPrompt(report, opts.agent)
    : formatHuman(report);
  if (opts.output) writeFileSync(opts.output, out + "\n");
  else console.log(out);
  if (opts.summary && process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, formatSummaryMarkdown(report) + "\n");
  if (opts.githubOutput && process.env.GITHUB_OUTPUT)
    appendFileSync(process.env.GITHUB_OUTPUT,
      `score=${report.score}\nverdict=${report.verdict}\ncritical-count=${report.counts.critical}\nwarning-count=${report.counts.warning}\nfiles-scanned=${report.filesScanned}\n`);
  process.exit(exitCodeFor(report, opts.failOn));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
