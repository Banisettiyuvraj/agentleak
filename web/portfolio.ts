// AgentLeak Slice 6: local watchlist (monitoring groundwork) + agency portfolio.
// Everything is per-browser localStorage. There is NO background monitoring on
// the static site — "check watchlist now" re-scans on click and diffs against
// the last saved result. Server design: docs/monitoring-backend.md.
// Only redacted metadata is stored/exported; secret values never enter here.

import type { ScanReport } from "../src/scanner.ts";
import type { SavedReport, StorageLike } from "./closure.ts";

export const WATCHLIST_KEY = "agentleak_watchlist_v1";
export const CLIENT_LABELS_KEY = "agentleak_client_labels_v1";
export const AGENCY_NAME_KEY = "agentleak_agency_name_v1";
export const MAX_WATCHLIST = 50;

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
    // Storage full/blocked: feature still works for this page view.
  }
}

const repoKey = (repo: string): string => repo.trim().toLowerCase();

// ---------------------------------------------------------------------------
// Watchlist
// ---------------------------------------------------------------------------

export interface WatchEntry {
  repo: string;
  client?: string;
  addedAt: string;
  lastCheckedAt?: string;
  lastScore?: number;
  lastVerdict?: ScanReport["verdict"];
  lastCritical?: number;
  lastWarning?: number;
}

export function loadWatchlist(storage: StorageLike): WatchEntry[] {
  const value = readJson<unknown>(storage, WATCHLIST_KEY, []);
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is WatchEntry =>
      !!item && typeof item === "object" && typeof (item as WatchEntry).repo === "string",
  );
}

export function addToWatchlist(
  storage: StorageLike,
  repo: string,
  options: { client?: string; report?: ScanReport; now?: string } = {},
): WatchEntry[] {
  const now = options.now ?? new Date().toISOString();
  const existing = loadWatchlist(storage);
  const found = existing.find((e) => repoKey(e.repo) === repoKey(repo));
  const entry: WatchEntry = found ?? { repo: repo.trim(), addedAt: now };
  if (options.client !== undefined) entry.client = options.client.trim() || undefined;
  if (options.report) applyReportToEntry(entry, options.report, now);
  const next = [entry, ...existing.filter((e) => e !== found)].slice(0, MAX_WATCHLIST);
  writeJson(storage, WATCHLIST_KEY, next);
  return next;
}

export function removeFromWatchlist(storage: StorageLike, repo: string): WatchEntry[] {
  const next = loadWatchlist(storage).filter((e) => repoKey(e.repo) !== repoKey(repo));
  writeJson(storage, WATCHLIST_KEY, next);
  return next;
}

function applyReportToEntry(entry: WatchEntry, report: ScanReport, now: string): void {
  entry.lastCheckedAt = now;
  entry.lastScore = report.score;
  entry.lastVerdict = report.verdict;
  entry.lastCritical = report.counts.critical;
  entry.lastWarning = report.counts.warning;
}

export function updateWatchEntry(
  storage: StorageLike,
  repo: string,
  report: ScanReport,
  now = new Date().toISOString(),
): WatchEntry[] {
  const list = loadWatchlist(storage);
  const entry = list.find((e) => repoKey(e.repo) === repoKey(repo));
  if (entry) {
    applyReportToEntry(entry, report, now);
    writeJson(storage, WATCHLIST_KEY, list);
  }
  return list;
}

export interface WatchAlert {
  repo: string;
  level: "critical" | "warning" | "good" | "info";
  message: string;
}

/** Diff a fresh report against the watchlist entry's last result. */
export function diffWatchEntry(entry: WatchEntry, report: ScanReport): WatchAlert[] {
  const alerts: WatchAlert[] = [];
  if (entry.lastCheckedAt === undefined) {
    alerts.push({
      repo: entry.repo,
      level: report.counts.critical ? "critical" : "info",
      message: `First check: ${report.score}/100 (${report.verdict}), ${report.counts.critical} critical, ${report.counts.warning} warning.`,
    });
    return alerts;
  }
  const prevCritical = entry.lastCritical ?? 0;
  const prevWarning = entry.lastWarning ?? 0;
  const prevScore = entry.lastScore ?? report.score;
  if (report.counts.critical > prevCritical) {
    alerts.push({
      repo: entry.repo,
      level: "critical",
      message: `New critical leak(s): ${prevCritical} → ${report.counts.critical}. Rotate first, then open the report.`,
    });
  } else if (report.counts.critical < prevCritical) {
    alerts.push({
      repo: entry.repo,
      level: "good",
      message: `Criticals down: ${prevCritical} → ${report.counts.critical}. Re-check for a proof receipt.`,
    });
  }
  if (report.counts.warning > prevWarning && report.counts.critical <= prevCritical) {
    alerts.push({
      repo: entry.repo,
      level: "warning",
      message: `Warnings up: ${prevWarning} → ${report.counts.warning} (risky agent settings).`,
    });
  }
  if (report.score !== prevScore) {
    alerts.push({
      repo: entry.repo,
      level: report.score < prevScore ? "warning" : "good",
      message: `Score ${prevScore} → ${report.score}/100 (${entry.lastVerdict ?? "?"} → ${report.verdict}).`,
    });
  }
  if (!alerts.length) {
    alerts.push({
      repo: entry.repo,
      level: "info",
      message: `No change: still ${report.score}/100 (${report.verdict}).`,
    });
  }
  return alerts;
}

// ---------------------------------------------------------------------------
// Agency portfolio: client labels, grouping, exports
// ---------------------------------------------------------------------------

export type ClientLabels = Record<string, string>;

export function loadClientLabels(storage: StorageLike): ClientLabels {
  const value = readJson<unknown>(storage, CLIENT_LABELS_KEY, {});
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as ClientLabels)
    : {};
}

export function setClientLabel(
  storage: StorageLike,
  repo: string,
  client: string,
): ClientLabels {
  const labels = loadClientLabels(storage);
  const trimmed = client.trim();
  if (trimmed) labels[repoKey(repo)] = trimmed;
  else delete labels[repoKey(repo)];
  writeJson(storage, CLIENT_LABELS_KEY, labels);
  return labels;
}

export function loadAgencyName(storage: StorageLike): string {
  return storage.getItem(AGENCY_NAME_KEY) ?? "";
}

export function saveAgencyName(storage: StorageLike, name: string): void {
  try {
    if (name.trim()) storage.setItem(AGENCY_NAME_KEY, name.trim());
    else storage.removeItem(AGENCY_NAME_KEY);
  } catch {
    // ignore blocked storage
  }
}

export interface PortfolioRepo {
  repo: string;
  client: string;
  score?: number;
  verdict?: ScanReport["verdict"];
  critical: number;
  warning: number;
  scannedAt?: string;
  findings: SavedReport["findings"];
}

export interface PortfolioGroup {
  client: string;
  repos: PortfolioRepo[];
  critical: number;
  warning: number;
  worstScore?: number;
}

export interface Portfolio {
  groups: PortfolioGroup[];
  repos: PortfolioRepo[];
  totalRepos: number;
  totalCritical: number;
  totalWarning: number;
  cleanRepos: number;
}

/**
 * Build the portfolio from the latest saved report per repo, plus watchlist
 * repos that have no saved report yet. Client label wins over watchlist client.
 */
export function buildPortfolio(
  savedReports: SavedReport[],
  labels: ClientLabels,
  watchlist: WatchEntry[] = [],
): Portfolio {
  const latest = new Map<string, SavedReport>();
  for (const report of [...savedReports].sort((a, b) => a.scannedAt.localeCompare(b.scannedAt))) {
    latest.set(repoKey(report.repo), report);
  }
  const repos = new Map<string, PortfolioRepo>();
  for (const report of latest.values()) {
    repos.set(repoKey(report.repo), {
      repo: report.repo,
      client: labels[repoKey(report.repo)] ?? "Unassigned",
      score: report.score,
      verdict: report.verdict,
      critical: report.counts.critical,
      warning: report.counts.warning,
      scannedAt: report.scannedAt,
      findings: report.findings,
    });
  }
  for (const entry of watchlist) {
    const key = repoKey(entry.repo);
    if (repos.has(key)) {
      if (!labels[key] && entry.client) repos.get(key)!.client = entry.client;
      continue;
    }
    repos.set(key, {
      repo: entry.repo,
      client: labels[key] ?? entry.client ?? "Unassigned",
      score: entry.lastScore,
      verdict: entry.lastVerdict,
      critical: entry.lastCritical ?? 0,
      warning: entry.lastWarning ?? 0,
      scannedAt: entry.lastCheckedAt,
      findings: [],
    });
  }

  const worstFirst = (a: PortfolioRepo, b: PortfolioRepo): number =>
    b.critical - a.critical ||
    (a.score ?? 101) - (b.score ?? 101) ||
    b.warning - a.warning ||
    a.repo.localeCompare(b.repo);

  const repoList = [...repos.values()].sort(worstFirst);
  const byClient = new Map<string, PortfolioRepo[]>();
  for (const repo of repoList) {
    const list = byClient.get(repo.client) ?? [];
    list.push(repo);
    byClient.set(repo.client, list);
  }
  const groups: PortfolioGroup[] = [...byClient.entries()]
    .map(([client, groupRepos]) => ({
      client,
      repos: groupRepos,
      critical: groupRepos.reduce((n, r) => n + r.critical, 0),
      warning: groupRepos.reduce((n, r) => n + r.warning, 0),
      worstScore: groupRepos.reduce<number | undefined>(
        (worst, r) => (r.score === undefined ? worst : Math.min(worst ?? r.score, r.score)),
        undefined,
      ),
    }))
    .sort((a, b) => b.critical - a.critical || (a.worstScore ?? 101) - (b.worstScore ?? 101));

  return {
    groups,
    repos: repoList,
    totalRepos: repoList.length,
    totalCritical: repoList.reduce((n, r) => n + r.critical, 0),
    totalWarning: repoList.reduce((n, r) => n + r.warning, 0),
    cleanRepos: repoList.filter((r) => r.verdict === "Clean").length,
  };
}

function csvCell(value: string | number | undefined): string {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Redacted CSV: one row per repo, plus one row per saved finding summary. */
export function portfolioCsv(portfolio: Portfolio): string {
  const lines = [
    ["client", "repo", "score", "verdict", "critical", "warning", "last_scanned", "finding_severity", "finding_type", "file", "location", "redacted_evidence"].join(","),
  ];
  for (const repo of portfolio.repos) {
    const base = [
      repo.client, repo.repo, repo.score, repo.verdict, repo.critical, repo.warning, repo.scannedAt,
    ];
    if (!repo.findings.length) {
      lines.push([...base, "", "", "", "", ""].map(csvCell).join(","));
    } else {
      for (const f of repo.findings) {
        lines.push(
          [...base, f.severity, f.type, f.file, f.structuralPath ?? "", f.redacted ?? ""]
            .map(csvCell)
            .join(","),
        );
      }
    }
  }
  return lines.join("\n") + "\n";
}

function escHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c] as string));
}

export interface WhiteLabelOptions {
  agencyName?: string;
  generatedAt?: string;
  /** Lifetime will allow removing the credit; groundwork keeps it visible. */
  includeCredit?: boolean;
}

/** Standalone white-label HTML report (print-to-PDF friendly, redacted only). */
export function whiteLabelHtml(portfolio: Portfolio, options: WhiteLabelOptions = {}): string {
  const agency = options.agencyName?.trim() || "Your agency";
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const includeCredit = options.includeCredit ?? true;
  const groupHtml = portfolio.groups
    .map(
      (group) => `<section>
      <h2>${escHtml(group.client)}</h2>
      <p>${group.repos.length} repo(s) · ${group.critical} critical · ${group.warning} warning${group.worstScore !== undefined ? ` · worst score ${group.worstScore}/100` : ""}</p>
      ${group.repos
        .map(
          (repo) => `<article>
        <h3>${escHtml(repo.repo)} — ${repo.score !== undefined ? `${repo.score}/100` : "not scanned yet"}${repo.verdict ? ` (${escHtml(repo.verdict)})` : ""}</h3>
        <p class="muted">${repo.critical} critical · ${repo.warning} warning${repo.scannedAt ? ` · last scanned ${escHtml(repo.scannedAt.slice(0, 10))}` : ""}</p>
        ${repo.findings.length
          ? `<ul>${repo.findings.map((f) => `<li><strong>${escHtml(f.severity)}</strong> ${escHtml(f.type)} — <code>${escHtml(f.file)}${f.structuralPath ? ` · ${escHtml(f.structuralPath)}` : ""}</code>${f.redacted ? ` · <code>${escHtml(f.redacted)}</code>` : ""}</li>`).join("")}</ul>`
          : `<p>No saved findings for this repo in the latest scan.</p>`}
      </article>`,
        )
        .join("")}
    </section>`,
    )
    .join("");

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>${escHtml(agency)} — Agent leak report</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:860px;margin:2rem auto;padding:0 1rem;color:#14202b}code{background:#eef2f6;padding:.1rem .4rem;border-radius:6px}.muted{color:#5b6b7a}article{border:1px solid #d7e0e8;border-radius:10px;padding:1rem;margin:.8rem 0}h2{margin-top:2rem}</style>
</head><body>
<h1>${escHtml(agency)} — AI agent leak report</h1>
<p>Generated ${escHtml(generatedAt.slice(0, 10))} · ${portfolio.totalRepos} repo(s) · ${portfolio.totalCritical} critical · ${portfolio.totalWarning} warning · ${portfolio.cleanRepos} clean</p>
<p>Findings are redacted (prefix + length only). Secret values are never included. Rotate any exposed secret first — deleting a file does not fix a leak, and forks/history may retain copies.</p>
${groupHtml || "<p>No repositories in this portfolio yet.</p>"}
<p class="muted">Scope: latest saved basic scan per repo in this browser. A clean result is not a guarantee the whole repo is safe.</p>
${includeCredit ? `<p class="muted">Checked with AgentLeak (Discover → Close → Prove). Lifetime members will be able to remove this credit line.</p>` : ""}
</body></html>`;
}
