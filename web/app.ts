// AgentLeak Slice 1 web app: landing + public repo scan + analysed report.
// Everything runs in the browser; the scanner is the shared Slice 0 engine.

import {
  scanFiles,
  generateFixPrompt,
  fixPromptTerminalLine,
  type AgentKind,
  type Finding,
  type ScanReport,
} from "../src/scanner.ts";
import { parseRepoInput, fetchRepoAgentFiles, ScanError, type FetchResult } from "./github.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const form = $<HTMLFormElement>("scan-form");
const input = $<HTMLInputElement>("repo-input");
const button = $<HTMLButtonElement>("scan-button");
const errorBox = $<HTMLParagraphElement>("scan-error");
const progressBox = $<HTMLParagraphElement>("scan-progress");
const reportBox = $<HTMLElement>("report");

let currentReport: ScanReport | null = null;
let currentRepo = "";

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c] as string));
}

async function copyText(text: string, note: HTMLElement): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  note.textContent = "Copied ✓";
  window.setTimeout(() => (note.textContent = ""), 2500);
}

function findingHtml(f: Finding): string {
  const where = f.structuralPath
    ? `${f.file} · ${f.structuralPath}`
    : f.line
      ? `${f.file} · line ${f.line}`
      : f.file;
  return `<article class="finding ${esc(f.severity)}">
    <span class="sev ${esc(f.severity)}">${esc(f.severity)}</span>
    <h4>${esc(f.title)}</h4>
    <p><code>${esc(where)}</code>${f.redacted ? ` · evidence <code>${esc(f.redacted)}</code>` : ""} · confidence: ${esc(f.confidence)}</p>
    <p><strong>What it unlocks:</strong> ${esc(f.unlocks)}</p>
    <p><strong>Fix:</strong></p>
    <ol>${f.fixSteps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
  </article>`;
}

function shareText(report: ScanReport): string {
  const link = location.origin + location.pathname;
  if (report.verdict === "Critical") {
    return `My AI coding agent left secrets in my repo config. AgentLeak found them in 30 seconds, in my browser. Check your Git before someone else does: ${link}`;
  }
  return `I checked my repo with AgentLeak: ${report.score}/100 (${report.verdict}). It scans agent config files for leaked keys, in your browser. Check yours: ${link}`;
}

function renderReport(report: ScanReport, fetched: FetchResult): void {
  currentReport = report;
  const secrets = report.findings.filter((f) => f.category === "secret" || f.category === "command-secret");
  const risks = report.findings.filter((f) => f.category === "authority" || f.category === "hygiene");
  const noAgentFiles = fetched.targetCount === 0;
  const link = location.origin + location.pathname;
  const text = shareText(report);
  const enc = encodeURIComponent;
  const badge = `[![AgentLeak Clean](https://img.shields.io/badge/AgentLeak-Clean-brightgreen)](${link})`;

  reportBox.innerHTML = `
    <div class="report-head">
      <div>
        <p class="eyebrow">Analysed report · basic scan</p>
        <h2>${esc(currentRepo)}</h2>
        <p class="muted">Branch <code>${esc(fetched.branch)}</code> · ${report.filesScanned} agent file${report.filesScanned === 1 ? "" : "s"} checked ·
        ${report.counts.critical} critical · ${report.counts.warning} warning ·
        scanned ${esc(report.scannedAt.slice(0, 10))} in your browser</p>
      </div>
      <div aria-label="Risk score ${report.score} out of 100, verdict ${esc(report.verdict)}">
        <div class="score">${report.score}<span class="muted" style="font-size:1rem">/100</span></div>
        <div class="verdict ${esc(report.verdict)}">${esc(report.verdict)}</div>
      </div>
    </div>

    ${noAgentFiles ? `<p><strong>No agent files found in this repo.</strong> That usually means no coding-agent config is committed — good. We still checked for <code>.env</code> and <code>.gitignore</code>.</p>` : ""}

    <div class="summary">
      <article><h3>What happened</h3><p>${esc(report.summary.whatHappened)}</p></article>
      <article><h3>How bad</h3><p>${esc(report.summary.howBad)}</p></article>
      <article><h3>Do this now</h3><p>${esc(report.summary.doThisNow)}</p></article>
    </div>

    ${secrets.length ? `<h3>Leaked secrets (${secrets.length})</h3>${secrets.map(findingHtml).join("")}` : ""}
    ${risks.length ? `<h3>Agent-risk warnings (${risks.length})</h3>${risks.map(findingHtml).join("")}` : ""}
    ${!report.findings.length ? `<p><strong>Clean.</strong> No leaked secrets or risky agent settings in the files checked.</p>` : ""}

    <p class="muted">Scope &amp; limits: basic scan of current agent files on this branch only.
    Git history, forks and exposure timeline are not checked yet (deep scan coming).
    ${fetched.truncated ? "Note: GitHub truncated this repo's file list, so some files may have been missed. " : ""}
    ${fetched.skippedLarge ? `${fetched.skippedLarge} oversized file(s) were skipped. ` : ""}
    A clean result is not a guarantee the whole repo is safe.</p>

    ${report.findings.length ? `
    <div class="fixbox">
      <h3>Fix it with your AI</h3>
      <p class="muted">Don't want to decode this report? Hand this ready prompt to your coding agent.
      It contains no secret values. Rotating secrets in provider dashboards stays your manual first step.</p>
      <div class="row">
        <label for="agent-select">Your agent</label>
        <select id="agent-select">
          <option value="claude-code">Claude Code</option>
          <option value="cursor">Cursor</option>
          <option value="codex">Codex</option>
          <option value="gemini-cli">Gemini CLI</option>
          <option value="copilot">GitHub Copilot</option>
          <option value="generic">Other / generic</option>
        </select>
        <button type="button" id="copy-prompt">Copy fix prompt</button>
        <button type="button" class="secondary" id="download-prompt">Download agentleak-fix.md</button>
        <span class="copied" id="copy-note" aria-live="polite"></span>
      </div>
      <p>Terminal: <code id="terminal-line"></code></p>
      <details><summary>Preview the fix prompt</summary><pre id="prompt-preview"></pre></details>
    </div>` : `
    <div class="fixbox">
      <h3>Show it's clean</h3>
      <p class="muted">Add this badge to your README. It links here so visitors can check their own repos.</p>
      <pre>${esc(badge)}</pre>
      <div class="row"><button type="button" id="copy-badge">Copy badge markdown</button>
      <span class="copied" id="copy-note" aria-live="polite"></span></div>
    </div>`}

    <div class="sharebox">
      <h3>Tell a friend</h3>
      <p class="muted">Most developers don't know their agent saves secrets into repo files. One share can save a friend's database.</p>
      <div class="row">
        <a class="btn secondary" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=${enc(text)}">Share on X</a>
        <a class="btn secondary" target="_blank" rel="noopener" href="https://wa.me/?text=${enc(text)}">WhatsApp</a>
        <a class="btn secondary" target="_blank" rel="noopener" href="https://www.linkedin.com/sharing/share-offsite/?url=${enc(link)}">LinkedIn</a>
        <a class="btn secondary" target="_blank" rel="noopener" href="https://t.me/share/url?url=${enc(link)}&text=${enc(text)}">Telegram</a>
        <button type="button" class="secondary" id="copy-link">Copy link</button>
        <button type="button" class="secondary" id="native-share" hidden>Share…</button>
        <span class="copied" id="share-note" aria-live="polite"></span>
      </div>
      <p class="muted">Share text carries score/verdict only — never finding details.
      If AgentLeak helped, <a href="https://github.com/jarvuuy-max/agentleak" target="_blank" rel="noopener">rate us with a GitHub star ★</a> — it builds trust for the next user.</p>
    </div>`;

  reportBox.hidden = false;
  reportBox.scrollIntoView({ behavior: "smooth", block: "start" });

  // Wire fix-prompt controls.
  const select = document.getElementById("agent-select") as HTMLSelectElement | null;
  if (select && currentReport) {
    const preview = $("prompt-preview");
    const terminal = $("terminal-line");
    const refresh = () => {
      const agent = select.value as AgentKind;
      preview.textContent = generateFixPrompt(currentReport!, agent);
      terminal.textContent = fixPromptTerminalLine(agent);
    };
    select.addEventListener("change", refresh);
    refresh();
    $("copy-prompt").addEventListener("click", () =>
      copyText(generateFixPrompt(currentReport!, select.value as AgentKind), $("copy-note")));
    $("download-prompt").addEventListener("click", () => {
      const blob = new Blob([generateFixPrompt(currentReport!, select.value as AgentKind)], { type: "text/markdown" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "agentleak-fix.md";
      a.click();
      URL.revokeObjectURL(a.href);
    });
  }
  const badgeBtn = document.getElementById("copy-badge");
  if (badgeBtn) badgeBtn.addEventListener("click", () => copyText(badge, $("copy-note")));

  $("copy-link").addEventListener("click", () => copyText(text, $("share-note")));
  const nativeBtn = $<HTMLButtonElement>("native-share");
  if (navigator.share) {
    nativeBtn.hidden = false;
    nativeBtn.addEventListener("click", () =>
      navigator.share({ title: "AgentLeak", text, url: link }).catch(() => {}));
  }
}

async function runScan(raw: string): Promise<void> {
  errorBox.hidden = true;
  reportBox.hidden = true;
  button.disabled = true;
  button.textContent = "Checking…";
  progressBox.hidden = false;
  try {
    const ref = parseRepoInput(raw);
    currentRepo = `${ref.owner}/${ref.repo}`;
    const fetched = await fetchRepoAgentFiles(ref, fetch, (step) => {
      progressBox.textContent = step;
    });
    progressBox.textContent = "Analysing in your browser — checking secrets, commands and permissions…";
    const report = scanFiles(fetched.files, { repoName: currentRepo });
    progressBox.hidden = true;
    renderReport(report, fetched);
    const url = new URL(location.href);
    url.searchParams.set("repo", currentRepo);
    history.replaceState(null, "", url);
  } catch (err) {
    progressBox.hidden = true;
    errorBox.textContent =
      err instanceof ScanError ? err.message : "Something went wrong while scanning. Try again.";
    errorBox.hidden = false;
  } finally {
    button.disabled = false;
    button.textContent = "Check leaks";
  }
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  void runScan(input.value);
});

$("try-own").addEventListener("click", () => {
  input.value = "jarvuuy-max/agentleak";
  void runScan(input.value);
});

// Deep link: ?repo=owner/repo auto-fills (does not auto-scan without a click
// unless it came from our own share/re-check flow).
const params = new URLSearchParams(location.search);
const preset = params.get("repo");
if (preset) input.value = preset;
