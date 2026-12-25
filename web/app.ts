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
import {
  checklistForFinding,
  checklistProgress,
  getChecklist,
  setChecklistStep,
  providerForFinding,
  diffReports,
  buildProofReceipt,
  finalizeReceipt,
  receiptHtml,
  receiptShareText,
  loadSavedReports,
  saveReportToLibrary,
  deleteSavedReport,
  scoreTrend,
  loadMetering,
  recordFeatureUse,
  meteringLabel,
  validateTestimonial,
  saveTestimonial,
  testimonialText,
  type ClosureDiff,
  type ProofReceipt,
  type SavedReport,
} from "./closure.ts";

import { runDeepScan, DEEP_CAPS, type DeepScanResult } from "./deep.ts";
import {
  loadWatchlist,
  addToWatchlist,
  removeFromWatchlist,
  updateWatchEntry,
  diffWatchEntry,
  loadClientLabels,
  setClientLabel,
  loadAgencyName,
  saveAgencyName,
  buildPortfolio,
  portfolioCsv,
  whiteLabelHtml,
  type WatchAlert,
} from "./portfolio.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const form = $<HTMLFormElement>("scan-form");
const input = $<HTMLInputElement>("repo-input");
const button = $<HTMLButtonElement>("scan-button");
const errorBox = $<HTMLParagraphElement>("scan-error");
const progressBox = $<HTMLParagraphElement>("scan-progress");
const reportBox = $<HTMLElement>("report");

let currentReport: ScanReport | null = null;
let currentRepo = "";
let currentFetched: FetchResult | null = null;
let currentToken: string | undefined;
let currentReceipt: ProofReceipt | null = null;
const storage: Storage = localStorage;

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

function downloadFile(name: string, content: string, type: string): void {
  const blob = new Blob([content], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

function renderLibrary(): void {
  const box = document.getElementById("library-body");
  if (!box) return;
  const reports = loadSavedReports(storage);
  const metering = loadMetering(storage);
  if (!reports.length) {
    box.innerHTML = `<p class="muted">No saved reports in this browser yet. Run a scan and AgentLeak will save the score, verdict and redacted finding summaries here — never secret values.</p>
      <p class="muted">Saved-library metering: ${esc(meteringLabel(metering, "saved-library"))}.</p>`;
    renderWatchlist();
    renderAgency();
    return;
  }
  box.innerHTML = `
    <p class="muted">Saved only in this browser (localStorage). Metadata + redacted summaries only; no secret values, no account sync yet.
    Metering: ${esc(meteringLabel(metering, "saved-library"))}.</p>
    <ul class="library-list">
      ${reports.map((r) => {
        const trend = scoreTrend(reports, r.repo);
        const trendText = trend.length > 1 ? ` · trend ${trend.map((t) => t.score).join(" → ")}` : "";
        return `<li>
          <div>
            <strong>${esc(r.repo)}</strong>
            <span class="muted">${esc(r.scannedAt.slice(0, 10))} · ${r.score}/100 · ${esc(r.verdict)} · ${r.counts.critical} critical · ${r.counts.warning} warning${esc(trendText)}</span>
          </div>
          <div class="row">
            <button type="button" class="secondary library-view" data-id="${esc(r.id)}">View</button>
            <button type="button" class="secondary library-delete" data-id="${esc(r.id)}">Delete</button>
          </div>
        </li>`;
      }).join("")}
    </ul>
    <div id="library-detail" aria-live="polite"></div>`;
  box.querySelectorAll<HTMLButtonElement>(".library-delete").forEach((btn) => {
    btn.addEventListener("click", () => {
      deleteSavedReport(storage, btn.dataset.id ?? "");
      renderLibrary();
    });
  });
  box.querySelectorAll<HTMLButtonElement>(".library-view").forEach((btn) => {
    btn.addEventListener("click", () => {
      const entry = loadSavedReports(storage).find((r) => r.id === btn.dataset.id);
      const detail = document.getElementById("library-detail");
      if (!entry || !detail) return;
      detail.innerHTML = savedReportHtml(entry);
      detail.querySelector<HTMLButtonElement>(".library-rescan")?.addEventListener("click", () => {
        input.value = entry.repo;
        void runScan(entry.repo);
      });
    });
  });
  renderWatchlist();
  renderAgency();
}

function savedReportHtml(r: SavedReport): string {
  return `<article class="saved-detail">
    <h3>${esc(r.repo)} — saved report</h3>
    <p class="muted">${esc(r.scannedAt)}${r.branch ? ` · branch ${esc(r.branch)}` : ""} · ${r.filesScanned} files checked · score ${r.score}/100 · ${esc(r.verdict)}</p>
    ${r.findings.length
      ? `<ul>${r.findings.map((f) => `<li><strong>${esc(f.severity)}</strong> ${esc(f.type)} — <code>${esc(f.file)}${f.structuralPath ? ` · ${esc(f.structuralPath)}` : ""}</code>${f.redacted ? ` · <code>${esc(f.redacted)}</code>` : ""}</li>`).join("")}</ul>`
      : `<p>No findings were saved for this scan.</p>`}
    <div class="row"><button type="button" class="secondary library-rescan">Re-scan this repo</button></div>
  </article>`;
}

function closureHtml(report: ScanReport, diff?: ClosureDiff): string {
  const progress = checklistProgress(storage, currentRepo, report.findings);
  const metering = loadMetering(storage);
  const checklist = report.findings.length
    ? report.findings.map((f, findingIndex) => {
        const provider = providerForFinding(f);
        const steps = checklistForFinding(f);
        const state = getChecklist(storage, currentRepo, f);
        return `<article class="checklist-card">
          <h4>${esc(f.title)} <span class="muted">(${esc(provider.name)})</span></h4>
          <p class="muted"><code>${esc(f.file)}${f.structuralPath ? ` · ${esc(f.structuralPath)}` : ""}</code>${f.redacted ? ` · <code>${esc(f.redacted)}</code>` : ""}</p>
          <ol class="checklist">
            ${steps.map((step, stepIndex) => `<li>
              <label>
                <input type="checkbox" class="closure-step" data-finding="${findingIndex}" data-step="${stepIndex}" ${state[stepIndex] ? "checked" : ""}>
                <span><strong>${esc(step.label)}</strong><br>${esc(step.detail)}
                ${step.url ? `<br><a href="${esc(step.url)}" target="_blank" rel="noopener">Open ${esc(provider.name)} dashboard ↗</a>` : ""}</span>
              </label>
            </li>`).join("")}
          </ol>
        </article>`;
      }).join("")
    : `<p>No open findings in this report. If you fixed leaks from an earlier scan, use re-check after a fresh scan with findings to compare before/after.</p>`;

  return `<div class="closurebox" id="closure">
    <h3>Close the leak</h3>
    ${diff ? `<p class="closure-result" role="status"><strong>Re-check result:</strong> ${esc(diff.summary)}</p>` : ""}
    <p class="muted">Ordered checklist per finding. Progress is saved in this browser by repo + redacted finding identity — never by secret value.
    ${progress.total ? `Progress: <strong id="closure-progress">${progress.done}/${progress.total} steps done</strong>.` : ""}</p>
    ${checklist}
    <div class="row">
      <button type="button" id="recheck-button">Re-check this repo</button>
      <span class="copied" id="recheck-note" aria-live="polite"></span>
    </div>
    <p class="muted">Closure metering: ${esc(meteringLabel(metering, "closure-recheck"))}.
    Lifetime checkout is not open yet (see Pricing); until server-side entitlement launches this is display only and never blocks fixing or proof.</p>
    ${diff?.receiptEligible ? `
    <div class="receiptbox">
      <h3>Proof receipt</h3>
      <p>All critical findings from the previous scan are closed in this re-check. Download a tamper-evident receipt (SHA-256 hash) for yourself or a client.</p>
      <p class="muted" id="receipt-hash">Computing receipt hash…</p>
      <div class="row">
        <button type="button" id="receipt-html">Download receipt HTML / PDF</button>
        <button type="button" class="secondary" id="receipt-json">Download receipt JSON</button>
        <button type="button" class="secondary" id="receipt-copy">Copy share summary</button>
        <span class="copied" id="receipt-note" aria-live="polite"></span>
      </div>
      <p class="muted">Receipt metering: ${esc(meteringLabel(metering, "proof-receipt"))}.</p>
      <p class="muted">Honest limit: this proves no remaining critical exposure was found in the basic-scan scope at re-check time. It does not prove no breach occurred.</p>
    </div>` : ""}
    ${diff && report.verdict === "Clean" ? `
    <form id="testimonial-form" class="testimonialbox">
      <h3>Help the next developer trust this</h3>
      <p class="muted">Optional. Saved only in this browser until you copy/send it. We publish only real testimonials with permission — nothing is posted automatically.</p>
      <label>Your words <textarea id="testimonial-quote" rows="3" placeholder="AgentLeak found a leaked key in my agent config and the fix prompt helped me close it."></textarea></label>
      <div class="form-grid">
        <label>Name <input id="testimonial-name" type="text" autocomplete="name"></label>
        <label>Role / company <input id="testimonial-role" type="text" placeholder="Indie dev / agency lead"></label>
        <label>GitHub or X handle <input id="testimonial-handle" type="text" placeholder="@handle"></label>
      </div>
      <label class="checkline"><input id="testimonial-permission" type="checkbox"> I give AgentLeak permission to publish this testimonial with my name/role/handle.</label>
      <div class="row">
        <button type="submit">Save testimonial draft</button>
        <button type="button" class="secondary" id="testimonial-copy">Copy testimonial text</button>
        <a class="btn secondary" id="testimonial-mailto" href="mailto:?subject=AgentLeak%20testimonial">Email it</a>
        <span class="copied" id="testimonial-note" aria-live="polite"></span>
      </div>
      <p class="error" id="testimonial-error" role="alert" hidden></p>
    </form>` : ""}
  </div>`;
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

function deepBoxHtml(fetched: FetchResult): string {
  const metering = loadMetering(storage);
  const watching = loadWatchlist(storage).some(
    (e) => e.repo.toLowerCase() === currentRepo.toLowerCase(),
  );
  return `<div class="deepbox" id="deep-scan">
    <h3>Deep scan: history, forks, timeline</h3>
    <p class="muted">Basic scan sees current files only. Deep scan also checks git history of agent
    files (a deleted secret is still readable there) and whether forks carry copies.
    Caps: ${DEEP_CAPS.maxPaths} paths, ${DEEP_CAPS.maxHistoryFiles} historical files,
    ${DEEP_CAPS.maxForksChecked} forks — partial results are labelled, never hidden.
    Without sign-in GitHub allows about 60 API calls/hour per network, so sign in via
    Check my Git for private repos and a higher limit.</p>
    <div class="row">
      <label for="deep-branch">Branch</label>
      <input id="deep-branch" class="text-input" type="text" value="${esc(fetched.branch)}" spellcheck="false">
      <button type="button" id="deep-button">Run deep scan</button>
      <button type="button" class="secondary" id="watch-add">${watching ? "Watching ✓ (update)" : "Add to watchlist"}</button>
      <span class="copied" id="deep-note" aria-live="polite"></span>
    </div>
    <p class="muted">Deep-scan metering: ${esc(meteringLabel(metering, "deep-scan"))}.</p>
    <div id="deep-result" aria-live="polite"></div>
  </div>`;
}

function deepResultHtml(result: DeepScanResult): string {
  const badge = (status: string) =>
    status === "still-present"
      ? `<span class="badge-exposure present">still present</span>`
      : status === "fork-copy"
        ? `<span class="badge-exposure fork">fork copy</span>`
        : `<span class="badge-exposure history">removed, still in history</span>`;
  return `
    <p><strong>Deep score ${result.deepScore}/100</strong> (basic ${result.currentScore}/100;
    history-only criticals and fork copies deduct more — formula in README).
    Branch <code>${esc(result.branch)}</code> · ${result.historyFilesScanned} historical file versions scanned ·
    ${result.commitsListed} commits listed across ${result.pathsQueried} paths ·
    forks checked ${result.forksChecked}/${result.forksTotal} · ${result.apiCalls} GitHub API calls.
    ${result.oldestExposureDays !== undefined ? `Oldest exposure: <strong>${result.oldestExposureDays} days</strong>.` : "No dated exposure found in the sampled history."}
    ${result.partial ? `<strong>Partial result</strong> — see notes below.` : ""}</p>
    ${result.findings.length
      ? result.findings.map(({ finding: f, exposure }) => `<article class="finding ${esc(f.severity)}">
          <span class="sev ${esc(f.severity)}">${esc(f.severity)}</span> ${badge(exposure.status)}
          ${exposure.forks.length ? `<span class="badge-exposure fork">in ${exposure.forks.length} fork(s)</span>` : ""}
          <h4>${esc(f.title)}</h4>
          <p><code>${esc(f.file)}${f.structuralPath ? ` · ${esc(f.structuralPath)}` : ""}</code>${f.redacted ? ` · evidence <code>${esc(f.redacted)}</code>` : ""}</p>
          <p class="muted">${exposure.firstSeen ? `First seen ${esc(exposure.firstSeen.slice(0, 10))}` : "First seen: unknown (not in sampled history)"}
          ${exposure.daysExposed !== undefined ? ` · exposed ~${exposure.daysExposed} days` : ""}
          ${exposure.commitShas.length ? ` · commits ${exposure.commitShas.slice(0, 4).map((s) => `<code>${esc(s.slice(0, 7))}</code>`).join(" ")}` : ""}
          ${exposure.forks.length ? ` · forks: ${exposure.forks.map(esc).join(", ")}` : ""}</p>
          <p><strong>What it unlocks:</strong> ${esc(f.unlocks)}</p>
        </article>`).join("")
      : `<p><strong>No findings</strong> in current files, sampled history, or checked forks. Sampled is not exhaustive — see caps above.</p>`}
    ${result.forksWithTargetFiles.length
      ? `<h4>Forks carrying agent files</h4><ul>${result.forksWithTargetFiles.map((f) =>
          `<li><code>${esc(f.fork)}</code> — ${f.targetFiles.length} agent file(s), ${f.critical} critical / ${f.findings} finding(s) in checked files</li>`).join("")}</ul>`
      : ""}
    <h4>Exposure timeline</h4>
    <ol class="timeline">${result.timeline.map((t) =>
      `<li><span class="muted">${esc(t.date.slice(0, 10))}</span> ${esc(t.label)}</li>`).join("")}</ol>
    ${result.notes.length ? `<h4>Scope notes</h4><ul>${result.notes.map((n) => `<li class="muted">${esc(n)}</li>`).join("")}</ul>` : ""}`;
}

interface RenderOptions {
  previousReport?: ScanReport;
  diff?: ClosureDiff;
  token?: string;
}

function renderReport(report: ScanReport, fetched: FetchResult, options: RenderOptions = {}): void {
  currentReport = report;
  currentFetched = fetched;
  currentToken = options.token;
  currentReceipt = null;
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
    Run the deep scan below for git history, forks and exposure timeline.
    ${fetched.truncated ? "Note: GitHub truncated this repo's file list, so some files may have been missed. " : ""}
    ${fetched.skippedLarge ? `${fetched.skippedLarge} oversized file(s) were skipped. ` : ""}
    A clean result is not a guarantee the whole repo is safe.</p>

    ${deepBoxHtml(fetched)}

    ${closureHtml(report, options.diff)}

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
      <h3>${options.diff?.receiptEligible ? "You closed a leak — tell a friend" : "Tell a friend"}</h3>
      <p class="muted">${options.diff?.receiptEligible
        ? "You just closed a critical leak. Tell a friend before theirs leaks."
        : "Most developers don't know their agent saves secrets into repo files. One share can save a friend's database."}</p>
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
      If AgentLeak helped, <a href="https://github.com/Banisettiyuvraj/agentleak" target="_blank" rel="noopener">rate us with a GitHub star ★</a> — it builds trust for the next user.</p>
    </div>`;

  reportBox.hidden = false;
  reportBox.scrollIntoView({ behavior: "smooth", block: "start" });

  // Wire Slice 4 closure controls.
  reportBox.querySelectorAll<HTMLInputElement>(".closure-step").forEach((box) => {
    box.addEventListener("change", () => {
      const finding = report.findings[Number(box.dataset.finding)];
      if (!finding) return;
      setChecklistStep(storage, currentRepo, finding, Number(box.dataset.step), box.checked);
      const progress = checklistProgress(storage, currentRepo, report.findings);
      const el = document.getElementById("closure-progress");
      if (el) el.textContent = `${progress.done}/${progress.total} steps done`;
    });
  });
  document.getElementById("recheck-button")?.addEventListener("click", () => {
    void runRecheck(report, fetched, options.token);
  });

  // Wire Slice 6 deep scan + watchlist.
  document.getElementById("watch-add")?.addEventListener("click", () => {
    addToWatchlist(storage, currentRepo, { report });
    renderWatchlist();
    renderAgency();
    const note = document.getElementById("deep-note");
    if (note) note.textContent = "On your watchlist ✓ (this browser only — no background monitoring yet)";
  });
  document.getElementById("deep-button")?.addEventListener("click", async () => {
    const btn = document.getElementById("deep-button") as HTMLButtonElement | null;
    const note = document.getElementById("deep-note");
    const out = document.getElementById("deep-result");
    const branchInput = document.getElementById("deep-branch") as HTMLInputElement | null;
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Deep scanning…";
    }
    try {
      const ref = parseRepoInput(currentRepo);
      const branch = branchInput?.value.trim();
      if (branch) ref.branch = branch;
      const sameBranch = !branch || branch === fetched.branch;
      const result = await runDeepScan(ref, fetch, {
        token: options.token,
        currentReport: sameBranch ? report : undefined,
        onProgress: (step) => {
          if (note) note.textContent = step;
        },
      });
      recordFeatureUse(storage, "deep-scan");
      if (out) out.innerHTML = deepResultHtml(result);
      if (note) note.textContent = result.partial ? "Deep scan done (partial — see notes)" : "Deep scan done ✓";
    } catch (err) {
      if (note) {
        note.textContent =
          err instanceof ScanError ? err.message : "Deep scan failed. Try again in a minute.";
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Run deep scan";
      }
    }
  });

  if (options.diff?.receiptEligible && options.previousReport) {
    const receiptDraft = buildProofReceipt(
      currentRepo,
      options.previousReport,
      report,
      options.diff,
      fetched.branch,
    );
    void finalizeReceipt(receiptDraft)
      .then((receipt) => {
        currentReceipt = receipt;
        const hashEl = document.getElementById("receipt-hash");
        if (hashEl) hashEl.innerHTML = `SHA-256 report hash: <code>${esc(receipt.reportHash ?? "")}</code>`;
      })
      .catch(() => {
        currentReceipt = receiptDraft;
        const hashEl = document.getElementById("receipt-hash");
        if (hashEl) hashEl.textContent = "Receipt ready; SHA-256 hash could not be computed in this browser context.";
      });
    const ensureReceipt = async (): Promise<ProofReceipt> => {
      if (!currentReceipt) currentReceipt = await finalizeReceipt(receiptDraft).catch(() => receiptDraft);
      return currentReceipt;
    };
    document.getElementById("receipt-html")?.addEventListener("click", async () => {
      const receipt = await ensureReceipt();
      recordFeatureUse(storage, "proof-receipt");
      downloadFile(`agentleak-proof-${currentRepo.replace("/", "-")}.html`, receiptHtml(receipt), "text/html");
    });
    document.getElementById("receipt-json")?.addEventListener("click", async () => {
      const receipt = await ensureReceipt();
      recordFeatureUse(storage, "proof-receipt");
      downloadFile(
        `agentleak-proof-${currentRepo.replace("/", "-")}.json`,
        JSON.stringify(receipt, null, 2),
        "application/json",
      );
    });
    document.getElementById("receipt-copy")?.addEventListener("click", async () => {
      const receipt = await ensureReceipt();
      await copyText(receiptShareText(receipt), $("receipt-note"));
    });
  }

  const testimonialForm = document.getElementById("testimonial-form") as HTMLFormElement | null;
  if (testimonialForm) {
    const readDraft = () => ({
      quote: $<HTMLTextAreaElement>("testimonial-quote").value,
      name: $<HTMLInputElement>("testimonial-name").value,
      role: $<HTMLInputElement>("testimonial-role").value,
      handle: $<HTMLInputElement>("testimonial-handle").value,
      permission: $<HTMLInputElement>("testimonial-permission").checked,
    });
    const showErrors = (errors: string[]) => {
      const el = $("testimonial-error");
      el.textContent = errors.join(" ");
      el.hidden = !errors.length;
      return !errors.length;
    };
    testimonialForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const draft = readDraft();
      if (!showErrors(validateTestimonial(draft))) return;
      const saved = saveTestimonial(storage, draft);
      const mailto = document.getElementById("testimonial-mailto") as HTMLAnchorElement | null;
      if (mailto) {
        mailto.href = `mailto:?subject=${encodeURIComponent("AgentLeak testimonial")}&body=${encodeURIComponent(testimonialText(saved))}`;
      }
      $("testimonial-note").textContent = "Saved in this browser ✓";
    });
    document.getElementById("testimonial-copy")?.addEventListener("click", () => {
      const draft = readDraft();
      if (!showErrors(validateTestimonial(draft))) return;
      const saved = saveTestimonial(storage, draft);
      void copyText(testimonialText(saved), $("testimonial-note"));
    });
  }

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

async function runRecheck(
  previousReport: ScanReport,
  previousFetched: FetchResult,
  token?: string,
): Promise<void> {
  const note = document.getElementById("recheck-note");
  const btn = document.getElementById("recheck-button") as HTMLButtonElement | null;
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Re-checking…";
  }
  if (note) note.textContent = "Fetching the repo again and comparing before/after…";
  try {
    const ref = parseRepoInput(currentRepo);
    ref.branch = previousFetched.branch;
    const fetched = await fetchRepoAgentFiles(ref, fetch, undefined, { token });
    const report = scanFiles(fetched.files, { repoName: currentRepo });
    const diff = diffReports(currentRepo, previousReport, report);
    recordFeatureUse(storage, "closure-recheck");
    saveReportToLibrary(storage, currentRepo, report, fetched.branch);
    renderLibrary();
    renderReport(report, fetched, { previousReport, diff, token });
  } catch (err) {
    if (note) {
      note.textContent = err instanceof ScanError ? err.message : "Re-check failed. Try again.";
    }
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Re-check this repo";
    }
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
    saveReportToLibrary(storage, currentRepo, report, fetched.branch);
    renderLibrary();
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
  input.value = "Banisettiyuvraj/agentleak";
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
      <a class="btn secondary" href="https://github.com/Banisettiyuvraj/agentleak" target="_blank" rel="noopener">Star on GitHub to follow launch ★</a>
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
  for (const result of cmgResults) {
    if (result.report) {
      saveReportToLibrary(storage, result.repo.fullName, result.report, result.fetched?.branch);
    }
  }
  renderLibrary();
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
        renderReport(r.report, r.fetched, { token });
      }
    });
  });
  document.getElementById("cmg-again")?.addEventListener("click", () => void cmgLoadRepos(token));
  document.getElementById("cmg-signout")?.addEventListener("click", cmgSignOut);
}

// ---------------------------------------------------------------------------
// Slice 5: pricing CTA (waitlist until real checkout) + license-key stub
// ---------------------------------------------------------------------------
import {
  PAYMENT_PROVIDER,
  CHECKOUT_URL,
  PAYMENT_PRODUCT_ID,
  WAITLIST_EMAIL,
  REPO_URL,
} from "./config.ts";
import {
  checkoutState,
  waitlistText,
  waitlistMailto,
  saveLicenseKeyDisplayOnly,
  loadLicenseKeyDisplayOnly,
  clearLicenseKeyDisplayOnly,
} from "./pricing.ts";

function renderLifetimeCta(): void {
  const box = document.getElementById("lifetime-cta");
  if (!box) return;
  const state = checkoutState({
    provider: PAYMENT_PROVIDER,
    checkoutUrl: CHECKOUT_URL,
    productId: PAYMENT_PRODUCT_ID,
    waitlistEmail: WAITLIST_EMAIL,
  });
  if (state.kind === "open") {
    const badge = document.getElementById("lifetime-badge");
    if (badge) badge.textContent = "checkout open";
    box.innerHTML = `
      <p><a class="btn" href="${esc(state.checkoutUrl)}" target="_blank" rel="noopener">Get Lifetime — pay once</a></p>
      <p class="muted">Secure checkout by ${esc(state.provider)} (merchant of record). We never see or store your card details. Read the <a href="refund.html">refund policy</a> first.</p>`;
    return;
  }
  const mailto = waitlistMailto(WAITLIST_EMAIL);
  box.innerHTML = `
    <p><strong>${esc(state.message)}</strong></p>
    <div class="row">
      ${mailto ? `<a class="btn" href="${esc(mailto)}">Join the waitlist by email</a>` : ""}
      <a class="btn ${mailto ? "secondary" : ""}" href="${esc(REPO_URL)}/issues/new?title=${encodeURIComponent("AgentLeak Lifetime waitlist")}&body=${encodeURIComponent(waitlistText())}" target="_blank" rel="noopener">Join the waitlist on GitHub</a>
      <button type="button" class="secondary" id="waitlist-copy">Copy waitlist text</button>
    </div>
    <p class="hint" id="waitlist-note" aria-live="polite">No payment, no card, no spam list — just a heads-up when checkout opens.</p>`;
  document.getElementById("waitlist-copy")?.addEventListener("click", () => {
    const note = document.getElementById("waitlist-note");
    if (note) void copyText(waitlistText(), note);
  });
}

function renderLicenseStub(): void {
  const formEl = document.getElementById("license-form") as HTMLFormElement | null;
  const inputEl = document.getElementById("license-input") as HTMLInputElement | null;
  const note = document.getElementById("license-note");
  const clearBtn = document.getElementById("license-clear") as HTMLButtonElement | null;
  if (!formEl || !inputEl || !note || !clearBtn) return;
  const saved = loadLicenseKeyDisplayOnly(storage);
  if (saved) {
    inputEl.value = saved;
    clearBtn.hidden = false;
    note.textContent = "A key is saved on this device (display only — verification not live, nothing unlocked).";
  }
  formEl.addEventListener("submit", (e) => {
    e.preventDefault();
    const result = saveLicenseKeyDisplayOnly(storage, inputEl.value);
    note.textContent = result.message;
    clearBtn.hidden = !loadLicenseKeyDisplayOnly(storage);
  });
  clearBtn.addEventListener("click", () => {
    clearLicenseKeyDisplayOnly(storage);
    inputEl.value = "";
    clearBtn.hidden = true;
    note.textContent = "Saved key removed from this device.";
  });
}

// ---------------------------------------------------------------------------
// Slice 6: watchlist (monitoring groundwork) + agency portfolio
// ---------------------------------------------------------------------------
let watchAlerts: WatchAlert[] = [];

function renderWatchlist(): void {
  const box = document.getElementById("watchlist-body");
  if (!box) return;
  const entries = loadWatchlist(storage);
  box.innerHTML = `
    <form id="watch-form" class="row">
      <label for="watch-input">Repo to watch</label>
      <input id="watch-input" class="text-input" type="text" placeholder="owner/repo" spellcheck="false">
      <button type="submit" class="secondary">Add to watchlist</button>
    </form>
    ${entries.length
      ? `<ul class="library-list">${entries.map((e) => `<li>
          <div><strong>${esc(e.repo)}</strong>
          <span class="muted">${e.client ? `${esc(e.client)} · ` : ""}${e.lastCheckedAt
            ? `last checked ${esc(e.lastCheckedAt.slice(0, 10))} · ${e.lastScore}/100 · ${esc(e.lastVerdict ?? "")} · ${e.lastCritical ?? 0} critical`
            : "not checked yet"}</span></div>
          <div class="row">
            <button type="button" class="secondary watch-remove" data-repo="${esc(e.repo)}">Remove</button>
          </div></li>`).join("")}</ul>
        <div class="row">
          <button type="button" id="watch-check">Check watchlist now</button>
          <span class="copied" id="watch-note" aria-live="polite"></span>
        </div>`
      : `<p class="muted">Watchlist is empty. Add a repo here, or use “Add to watchlist” on any report.</p>`}
    ${watchAlerts.length
      ? `<h3>Change alerts</h3><ul class="alert-list">${watchAlerts.map((a) =>
          `<li class="alert ${esc(a.level)}"><strong>${esc(a.repo)}:</strong> ${esc(a.message)}</li>`).join("")}</ul>`
      : ""}`;
  document.getElementById("watch-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = ($("watch-input") as HTMLInputElement).value.trim();
    if (!value) return;
    try {
      const ref = parseRepoInput(value);
      addToWatchlist(storage, `${ref.owner}/${ref.repo}`);
      renderWatchlist();
      renderAgency();
    } catch (err) {
      const note = document.getElementById("watch-note");
      if (note) note.textContent = err instanceof ScanError ? err.message : "Invalid repo.";
    }
  });
  box.querySelectorAll<HTMLButtonElement>(".watch-remove").forEach((btn) => {
    btn.addEventListener("click", () => {
      removeFromWatchlist(storage, btn.dataset.repo ?? "");
      renderWatchlist();
      renderAgency();
    });
  });
  document.getElementById("watch-check")?.addEventListener("click", () => void checkWatchlist());
}

async function checkWatchlist(): Promise<void> {
  const btn = document.getElementById("watch-check") as HTMLButtonElement | null;
  const note = document.getElementById("watch-note");
  const entries = loadWatchlist(storage);
  if (!entries.length) return;
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Checking…";
  }
  watchAlerts = [];
  const token = loadToken() ?? undefined;
  for (const entry of entries) {
    if (note) note.textContent = `Checking ${entry.repo}…`;
    try {
      const ref = parseRepoInput(entry.repo);
      const fetched = await fetchRepoAgentFiles(ref, fetch, undefined, { token });
      const report = scanFiles(fetched.files, { repoName: entry.repo });
      watchAlerts.push(...diffWatchEntry(entry, report));
      updateWatchEntry(storage, entry.repo, report);
      saveReportToLibrary(storage, entry.repo, report, fetched.branch);
    } catch (err) {
      watchAlerts.push({
        repo: entry.repo,
        level: "warning",
        message: err instanceof ScanError ? err.message : "Check failed; will retry next time.",
      });
    }
  }
  renderLibrary();
  renderWatchlist();
  renderAgency();
}

function renderAgency(): void {
  const box = document.getElementById("agency-body");
  if (!box) return;
  const portfolio = buildPortfolio(loadSavedReports(storage), loadClientLabels(storage), loadWatchlist(storage));
  const agencyName = loadAgencyName(storage);
  if (!portfolio.totalRepos) {
    box.innerHTML = `<p class="muted">No repos yet. Scan repos (public check, Check my Git, or watchlist) and they appear here, worst-first, ready to group by client.</p>`;
    return;
  }
  box.innerHTML = `
    <div class="summary-grid" aria-label="Portfolio summary">
      <div><b>${portfolio.totalRepos}</b>repos</div>
      <div><b>${portfolio.totalCritical}</b>open criticals</div>
      <div><b>${portfolio.totalWarning}</b>warnings</div>
      <div><b>${portfolio.cleanRepos}</b>clean</div>
      <div><b>${portfolio.groups.length}</b>clients</div>
    </div>
    ${portfolio.groups.map((group) => `
      <h3>${esc(group.client)} <span class="muted">· ${group.critical} critical · ${group.warning} warning${group.worstScore !== undefined ? ` · worst ${group.worstScore}/100` : ""}</span></h3>
      <ul class="library-list">${group.repos.map((r) => `<li>
        <div><strong>${esc(r.repo)}</strong>
        <span class="muted">${r.score !== undefined ? `${r.score}/100 · ${esc(r.verdict ?? "")} · ${r.critical} critical · ${r.warning} warning` : "not scanned yet"}${r.scannedAt ? ` · ${esc(r.scannedAt.slice(0, 10))}` : ""}</span></div>
        <label class="client-label">Client
          <input class="text-input client-input" type="text" data-repo="${esc(r.repo)}"
            value="${esc(r.client === "Unassigned" ? "" : r.client)}" placeholder="Client name">
        </label>
      </li>`).join("")}</ul>`).join("")}
    <div class="row">
      <label for="agency-name">Agency name (for white-label report)</label>
      <input id="agency-name" class="text-input" type="text" value="${esc(agencyName)}" placeholder="Your agency">
    </div>
    <div class="row">
      <button type="button" id="agency-html">Download white-label report (HTML)</button>
      <button type="button" class="secondary" id="agency-csv">Download portfolio CSV</button>
      <span class="copied" id="agency-note" aria-live="polite"></span>
    </div>
    <p class="muted">Exports are redacted (prefix + length only, never secret values) and built from the
    latest saved scan per repo in this browser. The white-label report carries a small AgentLeak credit
    line; Lifetime members will be able to remove it once checkout/entitlement launch.</p>`;
  box.querySelectorAll<HTMLInputElement>(".client-input").forEach((inputEl) => {
    inputEl.addEventListener("change", () => {
      setClientLabel(storage, inputEl.dataset.repo ?? "", inputEl.value);
      renderAgency();
    });
  });
  const nameInput = document.getElementById("agency-name") as HTMLInputElement | null;
  nameInput?.addEventListener("change", () => saveAgencyName(storage, nameInput.value));
  document.getElementById("agency-html")?.addEventListener("click", () => {
    const name = nameInput?.value.trim() ?? "";
    saveAgencyName(storage, name);
    downloadFile(
      "agentleak-agency-report.html",
      whiteLabelHtml(buildPortfolio(loadSavedReports(storage), loadClientLabels(storage), loadWatchlist(storage)), { agencyName: name }),
      "text/html",
    );
  });
  document.getElementById("agency-csv")?.addEventListener("click", () => {
    downloadFile(
      "agentleak-portfolio.csv",
      portfolioCsv(buildPortfolio(loadSavedReports(storage), loadClientLabels(storage), loadWatchlist(storage))),
      "text/csv",
    );
  });
}

renderLifetimeCta();
renderLicenseStub();
renderLibrary();
renderWatchlist();
renderAgency();

if (cmgBody) {
  if (!isCheckMyGitConfigured()) {
    renderCmgUnconfigured();
  } else {
    const existing = loadToken();
    if (existing) void cmgLoadRepos(existing);
    else renderCmgSignedOut();
  }
}
