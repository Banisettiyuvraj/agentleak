#!/usr/bin/env node
// Minimal local CLI: scan a folder's agent files, print redacted JSON report.
// Exit code 1 if critical findings exist (CI-friendly), 0 otherwise.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { scanFiles, generateFixPrompt, isTargetFile } from "./scanner.ts";
import type { AgentKind, ScanFile } from "./scanner.ts";

const root = process.argv[2] ?? ".";
const wantPrompt = process.argv.includes("--fix-prompt");
const agentArg = process.argv.find((a) => a.startsWith("--agent="))?.split("=")[1] as AgentKind | undefined;

const SKIP = new Set(["node_modules", ".git", "dist", "build", ".next"]);
const files: ScanFile[] = [];

function walk(dir: string): void {
  for (const entry of readdirSync(dir)) {
    if (SKIP.has(entry)) continue;
    const full = join(dir, entry);
    const rel = relative(root, full).replace(/\\/g, "/");
    if (statSync(full).isDirectory()) {
      walk(full);
    } else if (isTargetFile(rel)) {
      files.push({ path: rel, content: readFileSync(full, "utf8") });
    }
  }
}

walk(root);
const report = scanFiles(files, { repoName: root });
if (wantPrompt) {
  console.log(generateFixPrompt(report, agentArg ?? "generic"));
} else {
  console.log(JSON.stringify(report, null, 2));
}
process.exit(report.counts.critical > 0 ? 1 : 0);
