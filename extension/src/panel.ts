// Side panel: scan current/typed public repo or a local folder, show the
// analysed report, fix prompt, share/rate links. All scanning is local.

import {
  scanFiles, generateFixPrompt, fixPromptTerminalLine, isTargetFile,
  type AgentKind, type ScanFile, type ScanReport,
} from "../../src/scanner.ts";
import { fetchRepoAgentFiles, parseRepoInput, ScanError, MAX_FILES, MAX_FILE_BYTES } from "../../web/github.ts";

declare const chrome: any;

const SITE = "https://banisettiyuvraj.github.io/agentleak/";
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const input = $<HTMLInputElement>("repo-input");
const detected = $("detected");
const errorBox = $("scan-error");
const progress = $("scan-progress");
const reportBox = $("report");

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

let lastReport: ScanReport | null = null;
let lastRepoLabel = "";

function showError(msg: string): void {
  errorBox.textContent = msg;
  errorBox.hidden = !msg;
}
function showProgress(msg: string): void {
  progress.textContent = msg;
  progress.hidden = !msg;
}

function shareLinks(report: ScanReport): string {
  const text = report.verdict === "Clean"
    ? `I checked my Git with AgentLeak — clean, ${report.score}/100. Your AI coding agent may have leaked your keys. Check yours in 30 seconds:`
    : `Your AI coding agent may have leaked your keys into your repo. AgentLeak checks in 30 seconds and gives a fix prompt for your AI CLI:`;
  const enc = encodeURIComponent;
  return `<div class="actions">
    <a class="btn" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=${enc(text)}&url=${enc(SITE)}">Share on X</a>
    <a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${enc(`${text} ${SITE}`)}">WhatsApp</a>
    <a class="btn" target="_blank" rel="noopener" href="https://www.linkedin.com/sharing/share-offsite/?url=${enc(SITE)}">LinkedIn</a>
    <a class="btn" target="_blank" rel="noopener" href="https://t.me/share/url?url=${enc(SITE)}&text=${enc(text)}">Telegram</a>
    <button type="button" class="secondary" id="copy-share">Copy link</button>
    <a class="btn" target="_blank" rel="noopener" href="https://github.com/Banisettiyuvraj/agentleak">★ Star on GitHub</a>
  </div><p class="muted small" id="share-note" aria-live="polite"></p>`;
}

function renderReport(report: ScanReport, scopeNote: string): void {
  lastReport = report;
  const findings = report.findings.map((f) => `
    <article class="card ${esc(f.severity)}">
      <h3>${esc(f.severity === "critical" ? "Critical" : f.severity === "warning" ? "Warning" : "Info")} — ${esc(f.title)}</h3>
      <p><code>${esc(f.file)}</code>${f.structuralPath ? ` · <code>${esc(f.structuralPath)}</code>` : ""}${f.line ? ` · line ${f.line}` : ""}</p>
      ${f.redacted ? `<p>Evidence (redacted): <code>${esc(f.redacted)}</code></p>` : ""}
      <p><strong>What it unlocks:</strong> ${esc(f.unlocks)}</p>
      <ol>${f.fixSteps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
    </article>`).join("");

  reportBox.innerHTML = `
    <h2>Report — ${esc(lastRepoLabel)}</h2>
    <p><span class="score verdict-${esc(report.verdict)}">${report.score}/100</span>
       <strong class="verdict-${esc(report.verdict)}">${esc(report.verdict)}</strong>
       · ${report.counts.critical} critical · ${report.counts.warning} warnings · ${report.filesScanned} agent files scanned</p>
    <div class="card">
      <p><strong>What happened:</strong> ${esc(report.summary.whatHappened)}</p>
      <p><strong>How bad:</strong> ${esc(report.summary.howBad)}</p>
      <p><strong>Do this now:</strong> ${esc(report.summary.doThisNow)}</p>
    </div>
    ${findings || "<p>No findings in the agent files we checked.</p>"}
    <p class="muted small">${esc(scopeNote)}</p>
    <h3>Fix it with your AI</h3>
    <label for="agent-select">Your coding agent</label>
    <div class="row">
      <select id="agent-select">
        <option value="claude-code">Claude Code</option>
        <option value="cursor">Cursor</option>
        <option value="codex">Codex</option>
        <option value="gemini-cli">Gemini CLI</option>
        <option value="copilot">Copilot</option>
        <option value="generic">Other / generic</option>
      </select>
      <button type="button" id="copy-prompt">Copy fix prompt</button>
    </div>
    <div class="actions">
      <button type="button" class="secondary" id="download-prompt">Download agentleak-fix.md</button>
      <a class="btn" target="_blank" rel="noopener" href="${SITE}?repo=${encodeURIComponent(lastRepoLabel)}">Open full website report</a>
    </div>
    <p class="muted small">Terminal: <code id="terminal-line"></code></p>
    <p class="muted small" id="copy-note" aria-live="polite"></p>
    <details><summary>Preview fix prompt (contains no secret values)</summary><pre id="prompt-preview"></pre></details>
    <h3>Tell a friend</h3>
    ${shareLinks(report)}`;
  reportBox.hidden = false;

  const agentSelect = $<HTMLSelectElement>("agent-select");
  const refreshPrompt = () => {
    const agent = agentSelect.value as AgentKind;
    $("prompt-preview").textContent = generateFixPrompt(report, agent);
    $("terminal-line").textContent = fixPromptTerminalLine(agent);
  };
  agentSelect.addEventListener("change", refreshPrompt);
  refreshPrompt();

  $("copy-prompt").addEventListener("click", async () => {
    await navigator.clipboard.writeText(generateFixPrompt(report, agentSelect.value as AgentKind));
    $("copy-note").textContent = "Fix prompt copied. Paste it into your AI CLI, then come back and re-check.";
  });
  $("download-prompt").addEventListener("click", () => {
    const blob = new Blob([generateFixPrompt(report, agentSelect.value as AgentKind)], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "agentleak-fix.md";
    a.click();
    URL.revokeObjectURL(a.href);
  });
  $("copy-share").addEventListener("click", async () => {
    await navigator.clipboard.writeText(SITE);
    $("share-note").textContent = "Link copied.";
  });
  reportBox.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function scanRepo(raw: string): Promise<void> {
  showError("");
  let ref;
  try {
    ref = parseRepoInput(raw);
  } catch (e) {
    showError(e instanceof ScanError ? e.message : "That repo name looks invalid.");
    return;
  }
  lastRepoLabel = `${ref.owner}/${ref.repo}`;
  showProgress(`Fetching agent files from ${lastRepoLabel}…`);
  try {
    const result = await fetchRepoAgentFiles(ref);
    showProgress("Analysing…");
    const report = scanFiles(result.files, { repoName: lastRepoLabel });
    const notes = [
      `Basic scan of branch ${result.branch}: current agent files only. Git history, forks and exposure timeline come with the deep scan later — a clean result here is not a guarantee.`,
      result.targetCount === 0 ? "No agent config files were found in this repo." : "",
      result.truncated ? "This repo is very large; GitHub truncated the file list, so some files may be missed." : "",
      result.skippedLarge ? `${result.skippedLarge} oversized file(s) were skipped.` : "",
    ].filter(Boolean).join(" ");
    renderReport(report, notes);
  } catch (e) {
    showError(e instanceof ScanError ? e.message : "Something went wrong while scanning. Try again.");
  } finally {
    showProgress("");
  }
}

$("scan-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  void scanRepo(input.value);
});

// Local folder scan (before commit). Folder only; no zip parsing.
$<HTMLInputElement>("folder-input").addEventListener("change", async (ev) => {
  const list = [...(($<HTMLInputElement>("folder-input")).files ?? [])];
  showError("");
  if (!list.length) return;
  showProgress("Reading agent files from your folder…");
  const files: ScanFile[] = [];
  let skipped = 0;
  for (const file of list) {
    const rel = (file as any).webkitRelativePath || file.name;
    const path = rel.split("/").slice(1).join("/") || rel;
    if (!isTargetFile(path)) continue;
    if (file.size > MAX_FILE_BYTES || files.length >= MAX_FILES) { skipped++; continue; }
    files.push({ path, content: await file.text(), tracked: false });
  }
  lastRepoLabel = list[0] && (list[0] as any).webkitRelativePath
    ? (list[0] as any).webkitRelativePath.split("/")[0]
    : "local folder";
  const report = scanFiles(files, { repoName: lastRepoLabel });
  renderReport(report,
    `Local folder scan: ${files.length} agent file(s) read on this device, nothing uploaded.` +
    (skipped ? ` ${skipped} oversized/extra file(s) skipped.` : "") +
    " Git tracking is unknown locally, so tracked-file warnings are off; check .gitignore before committing.");
  showProgress("");
  void ev;
});

// Theme: follow OS by default, toggle persists in chrome.storage.local.
type Theme = "light" | "dark";
const themeToggle = $<HTMLButtonElement>("theme-toggle");
function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  const dark = theme === "dark";
  themeToggle.textContent = dark ? "☀ Light" : "☾ Dark";
  themeToggle.setAttribute("aria-pressed", String(dark));
  themeToggle.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
}
async function initTheme(): Promise<void> {
  let stored: string | undefined;
  try { stored = (await chrome.storage.local.get(["agentleakTheme"]))?.agentleakTheme; } catch { /* ignore */ }
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  applyTheme(stored === "dark" || stored === "light" ? stored : prefersDark ? "dark" : "light");
}
themeToggle.addEventListener("click", () => {
  const next: Theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(next);
  try { void chrome.storage.local.set({ agentleakTheme: next }); } catch { /* ignore */ }
});
void initTheme();

// Auto-detected repo: content script reports on load + SPA navigation via
// background -> session storage. Update input on open and on navigation,
// but never overwrite something the user typed themselves.
let detectedLabel = "";
let userEdited = false;
input.addEventListener("input", () => { userEdited = input.value !== detectedLabel; });

async function loadDetected(): Promise<void> {
  try {
    const store = chrome.storage.session ?? chrome.storage.local;
    const data = await store.get(["agentleakRepo"]);
    const repo = data?.agentleakRepo;
    if (repo?.owner && repo?.repo) {
      const label = `${repo.owner}/${repo.repo}`;
      if (!userEdited || input.value === detectedLabel || !input.value) {
        input.value = label;
        userEdited = false;
      }
      detectedLabel = label;
      detected.textContent = `Detected from your GitHub tab: ${label}. Press Check leaks.`;
    } else {
      if (detectedLabel && input.value === detectedLabel) input.value = "";
      detectedLabel = "";
      detected.textContent = "Open a GitHub repo page, or type one below.";
    }
  } catch { /* panel opened outside extension context */ }
}
void loadDetected();
try {
  chrome.storage.onChanged.addListener((changes: any, area: string) => {
    if ((area === "session" || area === "local") && "agentleakRepo" in changes) {
      void loadDetected();
    }
  });
} catch { /* ignore */ }
