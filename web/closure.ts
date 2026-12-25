// AgentLeak Slice 4: local-first closure + proof.
// No account backend yet: checklist state, saved reports, metering and
// testimonials live in the browser's localStorage. Secret values are never
// accepted here — only redacted finding identity/metadata from ScanReport.

import type { Finding, ScanReport } from "../src/scanner.ts";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const CHECKLIST_KEY = "agentleak_closure_checklists_v1";
export const LIBRARY_KEY = "agentleak_saved_reports_v1";
export const METERING_KEY = "agentleak_feature_uses_v1";
export const TESTIMONIAL_KEY = "agentleak_testimonial_draft_v1";
export const FREE_USE_LIMIT = 5;
export const MAX_SAVED_REPORTS = 50;

function readJson<T>(storage: StorageLike, key: string, fallback: T): T {
  try {
    const raw = storage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(storage: StorageLike, key: string, value: unknown): void {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full/blocked: closure still works for this page view.
  }
}

const cleanPart = (value: string | number | undefined): string =>
  String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");

/** Stable redacted identity for a finding. Contains no secret value. */
export function findingIdentity(repo: string, finding: Finding): string {
  return [
    cleanPart(repo),
    cleanPart(finding.ruleId),
    cleanPart(finding.type),
    cleanPart(finding.file),
    cleanPart(finding.structuralPath),
    cleanPart(finding.redacted),
  ].join("|");
}

export interface ProviderGuide {
  id: string;
  name: string;
  dashboardUrl?: string;
  rotateStep: string;
}

const PROVIDERS: Array<ProviderGuide & { match: RegExp }> = [
  {
    id: "supabase", name: "Supabase", match: /supabase/i,
    dashboardUrl: "https://supabase.com/dashboard/project/_/settings/api",
    rotateStep: "In Supabase, reset/rotate the exposed key or database password first. If this was the service-role key, treat the old key as fully public.",
  },
  {
    id: "stripe", name: "Stripe", match: /stripe/i,
    dashboardUrl: "https://dashboard.stripe.com/apikeys",
    rotateStep: "In Stripe Developers → API keys, roll/revoke the exposed key first and create a replacement.",
  },
  {
    id: "aws", name: "AWS", match: /\baws\b|amazon/i,
    dashboardUrl: "https://console.aws.amazon.com/iam/home#/security_credentials",
    rotateStep: "In AWS IAM, deactivate/delete the exposed access key first, then create a replacement with least privilege.",
  },
  {
    id: "github", name: "GitHub", match: /github/i,
    dashboardUrl: "https://github.com/settings/tokens",
    rotateStep: "In GitHub Settings → Developer settings, revoke the exposed token first, then create a narrowly scoped replacement if still needed.",
  },
  {
    id: "gitlab", name: "GitLab", match: /gitlab/i,
    dashboardUrl: "https://gitlab.com/-/user_settings/personal_access_tokens",
    rotateStep: "In GitLab access-token settings, revoke the exposed token first, then create a narrowly scoped replacement if still needed.",
  },
  {
    id: "npm", name: "npm", match: /\bnpm\b/i,
    dashboardUrl: "https://www.npmjs.com/settings/~/tokens",
    rotateStep: "In npm Access Tokens, revoke the exposed token first, then create a replacement with the smallest scope.",
  },
  {
    id: "openai", name: "OpenAI", match: /openai/i,
    dashboardUrl: "https://platform.openai.com/api-keys",
    rotateStep: "In OpenAI API keys, revoke the exposed key first, then create a replacement and check recent usage/billing.",
  },
  {
    id: "anthropic", name: "Anthropic", match: /anthropic|claude/i,
    dashboardUrl: "https://console.anthropic.com/settings/keys",
    rotateStep: "In Anthropic Console → API keys, disable/delete the exposed key first, then create a replacement and check recent usage.",
  },
  {
    id: "google", name: "Google Cloud", match: /google|gcp/i,
    dashboardUrl: "https://console.cloud.google.com/apis/credentials",
    rotateStep: "In Google Cloud Credentials, delete/regenerate the exposed key first, add API/application restrictions, and check usage/billing.",
  },
  {
    id: "slack", name: "Slack", match: /slack/i,
    dashboardUrl: "https://api.slack.com/apps",
    rotateStep: "In your Slack app settings, revoke/regenerate the exposed token first, then reinstall/update the app with the replacement.",
  },
  {
    id: "database", name: "Database", match: /database|mysql|postgres|mongodb|redis|dsn|connection/i,
    rotateStep: "Change the database password/credential in your database provider first. Assume anyone who saw the repo may already have copied it.",
  },
  {
    id: "private-key", name: "Private key", match: /private key|ssh/i,
    rotateStep: "Revoke/remove the exposed public key everywhere it was trusted first, then generate a fresh key pair. Never reuse the exposed private key.",
  },
];

export function providerForFinding(finding: Finding): ProviderGuide {
  const haystack = `${finding.ruleId} ${finding.type} ${finding.title}`;
  const found = PROVIDERS.find((p) => p.match.test(haystack));
  if (found) {
    const { match: _match, ...guide } = found;
    return guide;
  }
  return {
    id: "generic",
    name: "Provider",
    rotateStep: "Rotate/revoke this secret in the provider dashboard first, so the old value stops working.",
  };
}

export interface ChecklistStep {
  id: string;
  label: string;
  detail: string;
  url?: string;
}

export function checklistForFinding(finding: Finding): ChecklistStep[] {
  const provider = providerForFinding(finding);
  if (finding.category === "authority") {
    return [
      { id: "tighten", label: "Tighten the agent permission", detail: "Replace broad approval with the smallest command/tool permission that still works." },
      { id: "review", label: "Review what the agent can run", detail: "Check hooks, MCP servers and auto-approve settings for commands you would not run yourself." },
      { id: "commit", label: "Commit the safer config", detail: "Push the tightened config so every machine and teammate gets it." },
      { id: "recheck", label: "Re-check in AgentLeak", detail: "Run the re-check below and confirm this warning is gone." },
    ];
  }
  if (finding.category === "hygiene") {
    return [
      { id: "remove", label: "Remove the local-only file from git", detail: "Untrack it without deleting your local copy where appropriate." },
      { id: "gitignore", label: "Add gitignore protection", detail: "Ignore agent local settings, local instruction files and .env files." },
      { id: "rotate-if-needed", label: "Rotate anything that was inside", detail: "If the tracked file contained a secret, rotate that secret first — untracking alone is not enough." },
      { id: "recheck", label: "Re-check in AgentLeak", detail: "Run the re-check below and confirm this warning is gone." },
    ];
  }
  return [
    {
      id: "rotate",
      label: `1. Rotate/revoke first (${provider.name})`,
      detail: provider.rotateStep,
      url: provider.dashboardUrl,
    },
    {
      id: "update-env",
      label: "2. Update every place that used it",
      detail: "Put the new value in your local .env / secret manager and deployment settings. Never paste the new value into the repo, report, issue or chat.",
    },
    {
      id: "remove-repo",
      label: "3. Remove it from the repo",
      detail: `Remove the secret from ${finding.file}${finding.structuralPath ? ` (${finding.structuralPath})` : ""}; keep only a placeholder in .env.example if needed.`,
    },
    {
      id: "gitignore",
      label: "4. Add gitignore rules",
      detail: "Ignore .env files and local agent settings so the same leak does not return on the next commit.",
    },
    {
      id: "history",
      label: "5. Decide on git-history cleanup",
      detail: "If the repo was public, forks/clones may retain copies. History rewrite is optional cleanup; rotation in step 1 is the real fix.",
    },
    {
      id: "recheck",
      label: "6. Re-check in AgentLeak",
      detail: "Use the re-check button below. A clean re-check unlocks the proof receipt.",
    },
  ];
}

export type ChecklistState = Record<string, boolean[]>;

export function loadChecklists(storage: StorageLike): ChecklistState {
  const value = readJson<unknown>(storage, CHECKLIST_KEY, {});
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as ChecklistState)
    : {};
}

export function getChecklist(
  storage: StorageLike,
  repo: string,
  finding: Finding,
): boolean[] {
  const steps = checklistForFinding(finding);
  const saved = loadChecklists(storage)[findingIdentity(repo, finding)] ?? [];
  return steps.map((_, i) => saved[i] === true);
}

export function setChecklistStep(
  storage: StorageLike,
  repo: string,
  finding: Finding,
  stepIndex: number,
  checked: boolean,
): boolean[] {
  const all = loadChecklists(storage);
  const key = findingIdentity(repo, finding);
  const current = getChecklist(storage, repo, finding);
  if (stepIndex < 0 || stepIndex >= current.length) return current;
  current[stepIndex] = checked;
  all[key] = current;
  writeJson(storage, CHECKLIST_KEY, all);
  return current;
}

export function checklistProgress(
  storage: StorageLike,
  repo: string,
  findings: Finding[],
): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const finding of findings) {
    const state = getChecklist(storage, repo, finding);
    total += state.length;
    done += state.filter(Boolean).length;
  }
  return { done, total };
}

// ---------------------------------------------------------------------------
// Before / after diff
// ---------------------------------------------------------------------------

export interface ClosureDiff {
  closed: Finding[];
  stillOpen: Finding[];
  newlyFound: Finding[];
  criticalClosed: number;
  criticalStillOpen: number;
  scoreBefore: number;
  scoreAfter: number;
  summary: string;
  receiptEligible: boolean;
}

export function diffReports(repo: string, before: ScanReport, after: ScanReport): ClosureDiff {
  const beforeById = new Map(before.findings.map((f) => [findingIdentity(repo, f), f]));
  const afterById = new Map(after.findings.map((f) => [findingIdentity(repo, f), f]));
  const closed = before.findings.filter((f) => !afterById.has(findingIdentity(repo, f)));
  const stillOpen = after.findings.filter((f) => beforeById.has(findingIdentity(repo, f)));
  const newlyFound = after.findings.filter((f) => !beforeById.has(findingIdentity(repo, f)));
  const criticalClosed = closed.filter((f) => f.severity === "critical").length;
  const criticalStillOpen = after.findings.filter((f) => f.severity === "critical").length;
  const receiptEligible =
    before.counts.critical > 0 && after.counts.critical === 0;

  let summary: string;
  if (after.verdict === "Clean" && before.findings.length > 0) {
    summary = `Clean re-check. ${closed.length} finding${closed.length === 1 ? "" : "s"} closed, including ${criticalClosed} critical. Score ${before.score} → ${after.score}. You can download the proof receipt below.`;
  } else if (receiptEligible) {
    summary = `All critical findings are closed. ${stillOpen.length} lower-severity item${stillOpen.length === 1 ? "" : "s"} remain. Score ${before.score} → ${after.score}. You can download the proof receipt below.`;
  } else if (closed.length && !newlyFound.length) {
    summary = `Progress: ${closed.length} closed, ${stillOpen.length} still open. Score ${before.score} → ${after.score}. Keep going — rotate first, then re-check again.`;
  } else if (newlyFound.length) {
    summary = `${closed.length} closed, but ${newlyFound.length} new finding${newlyFound.length === 1 ? "" : "s"} appeared. Score ${before.score} → ${after.score}. Fix the new items before sharing a receipt.`;
  } else {
    summary = `No change yet: ${stillOpen.length} finding${stillOpen.length === 1 ? "" : "s"} still open. Score ${before.score} → ${after.score}. Rotation plus removing the secret from the repo is what changes this.`;
  }

  return {
    closed,
    stillOpen,
    newlyFound,
    criticalClosed,
    criticalStillOpen,
    scoreBefore: before.score,
    scoreAfter: after.score,
    summary,
    receiptEligible,
  };
}

// ---------------------------------------------------------------------------
// Saved reports library (metadata + redacted finding summaries only)
// ---------------------------------------------------------------------------

export interface SavedFindingSummary {
  identity: string;
  ruleId: string;
  severity: Finding["severity"];
  category: Finding["category"];
  type: string;
  title: string;
  file: string;
  structuralPath?: string;
  redacted?: string;
}

export interface SavedReport {
  id: string;
  repo: string;
  branch?: string;
  scannedAt: string;
  score: number;
  verdict: ScanReport["verdict"];
  counts: ScanReport["counts"];
  filesScanned: number;
  findings: SavedFindingSummary[];
}

export function summarizeReportForLibrary(
  repo: string,
  report: ScanReport,
  branch?: string,
): SavedReport {
  return {
    id: `${cleanPart(repo)}|${report.scannedAt}|${report.score}|${report.findings.length}`,
    repo,
    branch,
    scannedAt: report.scannedAt,
    score: report.score,
    verdict: report.verdict,
    counts: { ...report.counts },
    filesScanned: report.filesScanned,
    findings: report.findings.map((f) => ({
      identity: findingIdentity(repo, f),
      ruleId: f.ruleId,
      severity: f.severity,
      category: f.category,
      type: f.type,
      title: f.title,
      file: f.file,
      structuralPath: f.structuralPath,
      redacted: f.redacted,
    })),
  };
}

export function loadSavedReports(storage: StorageLike): SavedReport[] {
  const value = readJson<unknown>(storage, LIBRARY_KEY, []);
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is SavedReport =>
      !!item && typeof item === "object" &&
      typeof (item as SavedReport).id === "string" &&
      typeof (item as SavedReport).repo === "string" &&
      typeof (item as SavedReport).scannedAt === "string",
  );
}

export function saveReportToLibrary(
  storage: StorageLike,
  repo: string,
  report: ScanReport,
  branch?: string,
): SavedReport[] {
  const entry = summarizeReportForLibrary(repo, report, branch);
  const existing = loadSavedReports(storage).filter((item) => item.id !== entry.id);
  const next = [entry, ...existing]
    .sort((a, b) => b.scannedAt.localeCompare(a.scannedAt))
    .slice(0, MAX_SAVED_REPORTS);
  writeJson(storage, LIBRARY_KEY, next);
  return next;
}

export function deleteSavedReport(storage: StorageLike, id: string): SavedReport[] {
  const next = loadSavedReports(storage).filter((item) => item.id !== id);
  writeJson(storage, LIBRARY_KEY, next);
  return next;
}

export function scoreTrend(reports: SavedReport[], repo: string): Array<{ scannedAt: string; score: number }> {
  return reports
    .filter((r) => cleanPart(r.repo) === cleanPart(repo))
    .sort((a, b) => a.scannedAt.localeCompare(b.scannedAt))
    .map((r) => ({ scannedAt: r.scannedAt, score: r.score }));
}

// ---------------------------------------------------------------------------
// Metering groundwork (display only until Slice 5 payments)
// ---------------------------------------------------------------------------

export type MeteredFeature = "closure-recheck" | "proof-receipt" | "deep-scan" | "saved-library";
export type MeteringState = Partial<Record<MeteredFeature, number>>;

export function loadMetering(storage: StorageLike): MeteringState {
  const value = readJson<unknown>(storage, METERING_KEY, {});
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as MeteringState)
    : {};
}

/** Records a use for display. Never blocks: safety features stay available. */
export function recordFeatureUse(storage: StorageLike, feature: MeteredFeature): MeteringState {
  const state = loadMetering(storage);
  state[feature] = (state[feature] ?? 0) + 1;
  writeJson(storage, METERING_KEY, state);
  return state;
}

export function meteringLabel(state: MeteringState, feature: MeteredFeature): string {
  const used = state[feature] ?? 0;
  const remaining = Math.max(0, FREE_USE_LIMIT - used);
  return `${used} used · ${remaining} of ${FREE_USE_LIMIT} free uses left (display only until accounts/lifetime launch; closure and receipts are not blocked)`;
}

// ---------------------------------------------------------------------------
// Proof receipt
// ---------------------------------------------------------------------------

export interface ProofReceipt {
  kind: "agentleak-proof-receipt";
  version: 1;
  repo: string;
  branch?: string;
  foundAt: string;
  recheckedAt: string;
  scoreBefore: number;
  scoreAfter: number;
  verdictAfter: ScanReport["verdict"];
  closedFindings: SavedFindingSummary[];
  remainingFindings: SavedFindingSummary[];
  scope: string;
  limits: string;
  statement: string;
  reportHash?: string;
}

export function buildProofReceipt(
  repo: string,
  before: ScanReport,
  after: ScanReport,
  diff: ClosureDiff,
  branch?: string,
): ProofReceipt {
  const summarize = (f: Finding): SavedFindingSummary =>
    summarizeReportForLibrary(repo, { ...after, findings: [f] }).findings[0];
  return {
    kind: "agentleak-proof-receipt",
    version: 1,
    repo,
    branch,
    foundAt: before.scannedAt,
    recheckedAt: after.scannedAt,
    scoreBefore: before.score,
    scoreAfter: after.score,
    verdictAfter: after.verdict,
    closedFindings: diff.closed.map(summarize),
    remainingFindings: after.findings.map(summarize),
    scope: "Basic AgentLeak scan of current agent config files on the checked branch, run in the user's browser.",
    limits: "Git history, forks, other branches, deployed environments and provider-side usage were not checked in this basic scan.",
    statement:
      "This receipt records that AgentLeak's re-check found no remaining critical exposure in the stated scope at the re-check time. It does not prove that no breach occurred and is not a guarantee that the repository or connected systems are secure. Rotation of exposed secrets remains the owner's responsibility.",
  };
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export async function hashReceipt(receipt: ProofReceipt): Promise<string> {
  const { reportHash: _ignored, ...unsigned } = receipt;
  const bytes = new TextEncoder().encode(canonicalJson(unsigned));
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error("SHA-256 is not available in this browser/context.");
  const digest = await subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function finalizeReceipt(receipt: ProofReceipt): Promise<ProofReceipt> {
  return { ...receipt, reportHash: await hashReceipt(receipt) };
}

function escHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c] as string));
}

export function receiptShareText(receipt: ProofReceipt): string {
  return `AgentLeak proof receipt for ${receipt.repo}: critical agent-file leaks closed, re-check score ${receipt.scoreAfter}/100 (${receipt.verdictAfter}) on ${receipt.recheckedAt.slice(0, 10)}. Scope-limited basic scan; hash ${receipt.reportHash?.slice(0, 12) ?? "pending"}… Check your Git: https://banisettiyuvraj.github.io/agentleak/`;
}

export function receiptHtml(receipt: ProofReceipt): string {
  const rows = (items: SavedFindingSummary[]) =>
    items.length
      ? items.map((f) => `<tr><td>${escHtml(f.severity)}</td><td>${escHtml(f.type)}</td><td><code>${escHtml(f.file)}${f.structuralPath ? ` · ${escHtml(f.structuralPath)}` : ""}</code></td><td><code>${escHtml(f.redacted ?? "—")}</code></td></tr>`).join("")
      : `<tr><td colspan="4">None</td></tr>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AgentLeak proof receipt — ${escHtml(receipt.repo)}</title>
<style>
body{font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;color:#14202b;max-width:860px;margin:2rem auto;padding:0 1rem}
h1{font-size:1.8rem} .meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:.8rem}
.meta div{border:1px solid #d7e0e8;border-radius:10px;padding:.8rem} table{width:100%;border-collapse:collapse;margin:1rem 0}
th,td{border-bottom:1px solid #d7e0e8;text-align:left;padding:.55rem;vertical-align:top} code{word-break:break-all}
.notice{background:#fff7e6;border:1px solid #f0c36d;border-radius:10px;padding:1rem}
@media print{button{display:none} body{margin:0}}
</style></head><body>
<p><strong>AgentLeak</strong> · Discover → Close → Prove</p>
<h1>Proof receipt</h1>
<div class="meta">
<div><strong>Repository</strong><br>${escHtml(receipt.repo)}${receipt.branch ? `<br>Branch: ${escHtml(receipt.branch)}` : ""}</div>
<div><strong>Found</strong><br>${escHtml(receipt.foundAt)}</div>
<div><strong>Re-checked</strong><br>${escHtml(receipt.recheckedAt)}</div>
<div><strong>Score</strong><br>${receipt.scoreBefore}/100 → ${receipt.scoreAfter}/100 (${escHtml(receipt.verdictAfter)})</div>
</div>
<h2>Closed findings (redacted)</h2>
<table><thead><tr><th>Severity</th><th>Type</th><th>Location</th><th>Evidence</th></tr></thead><tbody>${rows(receipt.closedFindings)}</tbody></table>
<h2>Remaining findings (redacted)</h2>
<table><thead><tr><th>Severity</th><th>Type</th><th>Location</th><th>Evidence</th></tr></thead><tbody>${rows(receipt.remainingFindings)}</tbody></table>
<h2>Scope and limits</h2>
<p>${escHtml(receipt.scope)}</p><p>${escHtml(receipt.limits)}</p>
<div class="notice"><strong>Honest wording:</strong> ${escHtml(receipt.statement)}</div>
<p><strong>SHA-256 report hash:</strong><br><code>${escHtml(receipt.reportHash ?? "not computed")}</code></p>
<p>Verify by hashing the canonical JSON receipt without the reportHash field. This is a tamper-evident hash, not a third-party signature.</p>
<button onclick="window.print()">Print / save as PDF</button>
</body></html>`;
}

// ---------------------------------------------------------------------------
// Testimonial draft (local only; nothing is published automatically)
// ---------------------------------------------------------------------------

export interface TestimonialDraft {
  quote: string;
  name: string;
  role: string;
  handle: string;
  permission: boolean;
  savedAt: string;
}

export function validateTestimonial(input: Omit<TestimonialDraft, "savedAt">): string[] {
  const errors: string[] = [];
  if (input.quote.trim().length < 12) errors.push("Write at least a short sentence about what AgentLeak helped you close.");
  if (!input.name.trim()) errors.push("Add your name so the testimonial is real and attributable.");
  if (!input.permission) errors.push("Tick permission if we may publish it. Without permission we will not publish.");
  return errors;
}

export function saveTestimonial(storage: StorageLike, input: Omit<TestimonialDraft, "savedAt">): TestimonialDraft {
  const errors = validateTestimonial(input);
  if (errors.length) throw new Error(errors.join(" "));
  const draft = { ...input, savedAt: new Date().toISOString() };
  writeJson(storage, TESTIMONIAL_KEY, draft);
  return draft;
}

export function loadTestimonial(storage: StorageLike): TestimonialDraft | null {
  const value = readJson<unknown>(storage, TESTIMONIAL_KEY, null);
  return value && typeof value === "object" ? (value as TestimonialDraft) : null;
}

export function testimonialText(draft: TestimonialDraft): string {
  const who = [draft.name, draft.role, draft.handle].filter(Boolean).join(" · ");
  return `“${draft.quote.trim()}”\n— ${who}\nPermission to publish: ${draft.permission ? "yes" : "no"}`;
}
