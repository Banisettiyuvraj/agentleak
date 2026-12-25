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

// ---------------------------------------------------------------------------
// Slice 3: Check my Git (GitHub App device flow, token in sessionStorage)
// ---------------------------------------------------------------------------
import {
  GITHUB_APP_CLIENT_ID,
  isCheckMyGitConfigured,
  githubAppInstallUrl,
} from "./config.ts";
import {
  requestDeviceCode,
  pollForToken,
  saveToken,
  loadToken,
  clearToken,
  fetchAccountLogin,
  listAccessibleRepos,
  scanAccountRepos,
  summarizeAccount,
  AuthError,
  type AccountRepo,
  type RepoScanResult,
} from "./check-my-git.ts";

const cmgBody = document.getElementById("cmg-body") as HTMLElement | null;
let cmgRepos: AccountRepo[] = [];
let cmgResults: RepoScanResult[] = [];
let cmgPolling = false;

function cmgError(err: unknown): string {
  return err instanceof AuthError || err instanceof ScanError
    ? err.message
    : "Something went wrong. Try again.";
}

function renderCmg(html: string): void {
  if (cmgBody) cmgBody.innerHTML = html;
}

function renderCmgUnconfigured(): void {
  const badge = document.getElementById("cmg-badge");
  if (badge) badge.textContent = "launching soon";
  renderCmg(`
    <p><strong>Check my Git is launching soon.</strong> The sign-in code is built and tested;
    it switches on when our GitHub App is created and its public Client ID is added.
    Until then, the public-repo check above works now — no sign-in needed.</p>
    <div class="row">
      <a class="btn" href="#scan-form">Check a public repo</a>
      <a class="btn secondary" href="https://github.com/jarvuuy-max/agentleak" target="_blank" rel="noopener">Star on GitHub to follow launch ★</a>
    </div>`);
}

function renderCmgSignedOut(message = ""): void {
  renderCmg(`
    ${message ? `<p class="error" role="alert">${esc(message)}</p>` : ""}
    <p>One sign-in, every selected repo checked. You will enter a short code on GitHub — we never see your password.</p>
    <div class="row"><button type="button" id="cmg-signin">Sign in with GitHub</button></div>`);
  document.getElementById("cmg-signin")?.addEventListener("click", () => void cmgSignIn());
}

async function cmgSignIn(): Promise<void> {
  renderCmg(`<p class="progress">Asking GitHub for a sign-in code…</p>`);
  try {
    const device = await requestDeviceCode(GITHUB_APP_CLIENT_ID);
    cmgPolling = true;
    renderCmg(`
      <p>1. Open <a href="${esc(device.verificationUri)}" target="_blank" rel="noopener">github.com/login/device</a></p>
      <p>2. Enter this code:</p>
      <p class="code" aria-label="Sign-in code">${esc(device.userCode)}</p>
      <div class="row">
        <button type="button" class="secondary" id="cmg-copy-code">Copy code</button>
        <span class="copied" id="cmg-copy-note" aria-live="polite"></span>
        <button type="button" class="secondary" id="cmg-cancel">Cancel</button>
      </div>
      <p class="progress" id="cmg-waiting" aria-live="polite">Waiting for you to approve on GitHub…</p>`);
    document.getElementById("cmg-copy-code")?.addEventListener("click", () =>
      copyText(device.userCode, $("cmg-copy-note")));
    document.getElementById("cmg-cancel")?.addEventListener("click", () => {
      cmgPolling = false;
    });
    const token = await pollForToken({
      clientId: GITHUB_APP_CLIENT_ID,
      deviceCode: device.deviceCode,
      intervalSec: device.intervalSec,
      expiresInSec: device.expiresInSec,
      shouldContinue: () => cmgPolling,
      onWaiting: (left) => {
        const el = document.getElementById("cmg-waiting");
        if (el) el.textContent = `Waiting for you to approve on GitHub… code expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
      },
    });
    cmgPolling = false;
    saveToken(token);
    await cmgLoadRepos(token);
  } catch (err) {
    cmgPolling = false;
    renderCmgSignedOut(cmgError(err));
  }
}

async function cmgLoadRepos(token: string): Promise<void> {
  renderCmg(`<p class="progress">Signed in. Loading repositories you gave AgentLeak access to…</p>`);
  try {
    const [login, repos] = await Promise.all([
      fetchAccountLogin(token).catch(() => ""),
      listAccessibleRepos(token),
    ]);
    cmgRepos = repos;
    const installUrl = githubAppInstallUrl();
    if (!repos.length) {
      renderCmg(`
        <p><strong>Signed in${login ? ` as ${esc(login)}` : ""}, but no repositories are selected yet.</strong></p>
        <p>Install the AgentLeak GitHub App and choose the repos to check (read-only). Then come back and reload this list.</p>
        <div class="row">
          ${installUrl ? `<a class="btn" href="${esc(installUrl)}" target="_blank" rel="noopener">Install / select repositories</a>` : ""}
          <button type="button" class="secondary" id="cmg-reload">Reload list</button>
          <button type="button" class="secondary" id="cmg-signout">Sign out</button>
        </div>`);
    } else {
      renderCmg(`
        <p><strong>Signed in${login ? ` as ${esc(login)}` : ""}.</strong>
        ${repos.length} repositor${repos.length === 1 ? "y" : "ies"} available. Pick which to check — worst results will be shown first.</p>
        <ul class="repo-list">
          ${repos.map((r, i) => `<li><label>
            <input type="checkbox" class="cmg-repo" value="${i}" checked>
            <span><strong>${esc(r.fullName)}</strong> <span class="muted">${r.isPrivate ? "private" : "public"} · ${esc(r.defaultBranch)}</span></span>
          </label></li>`).join("")}
        </ul>
        <div class="row">
          <button type="button" id="cmg-scan">Check selected repos</button>
          ${installUrl ? `<a class="btn secondary" href="${esc(installUrl)}" target="_blank" rel="noopener">Change selected repos</a>` : ""}
          <button type="button" class="secondary" id="cmg-signout">Sign out</button>
        </div>
        <p class="muted">Basic scan per repo (current agent files). Up to 50 repos per run.
        Token stays in this tab; sign out clears it.</p>`);
      document.getElementById("cmg-scan")?.addEventListener("click", () => void cmgScan(token));
    }
    document.getElementById("cmg-reload")?.addEventListener("click", () => void cmgLoadRepos(token));
    document.getElementById("cmg-signout")?.addEventListener("click", cmgSignOut);
  } catch (err) {
    if (err instanceof AuthError && err.kind === "expired") clearToken();
    renderCmgSignedOut(cmgError(err));
  }
}

function cmgSignOut(): void {
  clearToken();
  cmgRepos = [];
  cmgResults = [];
  renderCmgSignedOut();
}

async function cmgScan(token: string): Promise<void> {
  const picked = [...document.querySelectorAll<HTMLInputElement>(".cmg-repo:checked")]
    .map((el) => cmgRepos[Number(el.value)])
    .filter(Boolean);
  if (!picked.length) {
    renderCmgSignedOut("Pick at least one repository to check.");
    return;
  }
  renderCmg(`<p class="progress" id="cmg-scan-progress" aria-live="polite">Starting…</p>`);
  cmgResults = await scanAccountRepos(picked, token, fetch, (done, total, repo) => {
    const el = document.getElementById("cmg-scan-progress");
    if (el && repo) el.textContent = `Checking ${Math.min(done + 1, total)}/${total}: ${repo.fullName}…`;
  });
  const s = summarizeAccount(cmgResults);
  renderCmg(`
    <h3>Your Git, ranked worst-first</h3>
    <div class="summary-grid" aria-label="Account summary">
      <div><b>${s.total}</b>repos checked</div>
      <div><b>${s.critical}</b>critical</div>
      <div><b>${s.warning}</b>warning</div>
      <div><b>${s.clean}</b>clean</div>
      <div><b>${s.exposedSecrets}</b>exposed secrets</div>
    </div>
    <p>${s.fixFirst
      ? `<strong>Fix first:</strong> <code>${esc(s.fixFirst)}</code> — open its report below and hand the fix prompt to your AI.`
      : `<strong>All checked repos are clean</strong> in this basic scan. History/fork deep scan is still coming, so keep rotating anything you ever committed.`}</p>
    <p class="muted">Oldest exposure: not known in basic scan (needs git history — deep scan slice).
    ${s.errors ? `${s.errors} repo(s) could not be scanned; see list.` : ""}</p>
    <ul class="result-list">
      ${cmgResults.map((r, i) => `<li><button type="button" class="cmg-result" data-i="${i}" ${r.report ? "" : "disabled"}>
        <span><strong>${esc(r.repo.fullName)}</strong> <span class="muted">${r.repo.isPrivate ? "private" : "public"}</span></span>
        <span>${r.report
          ? `<span class="verdict ${esc(r.report.verdict)}">${esc(r.report.verdict)}</span> · ${r.report.score}/100 · ${r.report.counts.critical} critical`
          : `<span class="error">${esc(r.error ?? "scan failed")}</span>`}</span>
      </button></li>`).join("")}
    </ul>
    <div class="row">
      <button type="button" class="secondary" id="cmg-again">Check again</button>
      <button type="button" class="secondary" id="cmg-signout">Sign out</button>
    </div>
    <p class="muted">Click a repo for its full analysed report, fix prompt and share options below.</p>`);
  document.querySelectorAll<HTMLButtonElement>(".cmg-result").forEach((btn) => {
    btn.addEventListener("click", () => {
      const r = cmgResults[Number(btn.dataset.i)];
      if (r?.report && r.fetched) {
        currentRepo = r.repo.fullName;
        renderReport(r.report, r.fetched);
      }
    });
  });
  document.getElementById("cmg-again")?.addEventListener("click", () => void cmgLoadRepos(token));
  document.getElementById("cmg-signout")?.addEventListener("click", cmgSignOut);
}

if (cmgBody) {
  if (!isCheckMyGitConfigured()) {
    renderCmgUnconfigured();
  } else {
    const existing = loadToken();
    if (existing) void cmgLoadRepos(existing);
    else renderCmgSignedOut();
  }
}
