// AgentLeak Slice 6: client-side deep scan.
// History + forks via the GitHub API, scanned in the browser with the shared
// engine. Caps are explicit and partial results are labelled — unauthenticated
// GitHub allows roughly 60 API calls/hour/IP, so a deep scan can hit the limit.
// Secret values are never returned: only redacted findings + timeline metadata.

import { isTargetFile, scanFiles, type Finding, type ScanReport } from "../src/scanner.ts";
import { findingIdentity } from "./closure.ts";
import { ScanError, selectTargetFiles, type RepoRef, type TreeEntry } from "./github.ts";

export const DEEP_CAPS = {
  /** Candidate agent-file paths whose history we query. */
  maxPaths: 16,
  /** Commits listed per path (one API page). */
  commitsPerPath: 30,
  /** Historical file versions actually downloaded + scanned, total. */
  maxHistoryFiles: 48,
  /** Forks listed from the API. */
  maxForksListed: 100,
  /** Forks whose trees we inspect. */
  maxForksChecked: 20,
  /** Target files downloaded + scanned per fork. */
  maxFilesPerFork: 3,
} as const;

/** Known agent-file paths queried for history even if deleted from HEAD. */
export const HISTORY_CANDIDATE_PATHS = [
  ".claude/settings.local.json",
  ".claude/settings.json",
  "CLAUDE.md",
  "CLAUDE.local.md",
  "AGENTS.md",
  "GEMINI.md",
  ".mcp.json",
  ".cursor/mcp.json",
  ".cursorrules",
  ".vscode/mcp.json",
  ".windsurf/mcp.json",
  ".codex/config.toml",
  ".gemini/settings.json",
  "opencode.json",
  ".github/copilot-instructions.md",
  ".env",
];

export type ExposureStatus = "still-present" | "removed-but-in-history" | "fork-copy";

export interface Exposure {
  status: ExposureStatus;
  /** Earliest commit date (ISO) where this finding was seen, if known. */
  firstSeen?: string;
  /** Latest historical commit date where it was seen, if known. */
  lastSeenInHistory?: string;
  /** Days from firstSeen to scan time (or to removal scan time). */
  daysExposed?: number;
  commitShas: string[];
  /** Fork full names carrying a copy of this finding. */
  forks: string[];
}

export interface DeepFinding {
  finding: Finding;
  exposure: Exposure;
}

export interface TimelineEntry {
  date: string;
  kind: "first-seen" | "still-present" | "removed-but-in-history" | "fork-copy" | "scanned";
  label: string;
}

export interface ForkPresence {
  fork: string;
  defaultBranch: string;
  targetFiles: string[];
  findings: number;
  critical: number;
}

export interface DeepScanResult {
  repo: string;
  branch: string;
  scannedAt: string;
  /** Basic report for the branch HEAD, for score comparison. */
  currentScore: number;
  /** Current score minus history-only/fork deductions (transparent, see deepScore). */
  deepScore: number;
  findings: DeepFinding[];
  timeline: TimelineEntry[];
  oldestExposureDays?: number;
  pathsQueried: number;
  commitsListed: number;
  historyFilesScanned: number;
  forksTotal: number;
  forksChecked: number;
  forksWithTargetFiles: ForkPresence[];
  apiCalls: number;
  /** Partial-result honesty: caps hit, rate limit, skipped sections. */
  notes: string[];
  partial: boolean;
}

export interface Observation {
  finding: Finding;
  source: "current" | "history" | "fork";
  commitSha?: string;
  commitDate?: string;
  fork?: string;
}

const DAY_MS = 86_400_000;

export function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.parse(fromIso);
  const to = Date.parse(toIso);
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.max(0, Math.floor((to - from) / DAY_MS));
}

/**
 * Pick which historical commits to download for one path: oldest + newest
 * first (they bound the exposure window), then evenly spaced middles.
 */
export function selectHistoricalCommits<T extends { sha: string; date: string }>(
  commits: T[],
  cap: number,
): T[] {
  const sorted = [...commits].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length <= cap) return sorted;
  if (cap <= 0) return [];
  const picked = new Map<string, T>();
  picked.set(sorted[0].sha, sorted[0]);
  if (cap > 1) picked.set(sorted[sorted.length - 1].sha, sorted[sorted.length - 1]);
  const step = (sorted.length - 1) / Math.max(1, cap - 1);
  for (let i = 1; picked.size < cap && i < cap; i++) {
    const item = sorted[Math.round(i * step)];
    picked.set(item.sha, item);
  }
  return [...picked.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Merge current/history/fork observations into one timeline-aware list. */
export function mergeObservations(
  repo: string,
  observations: Observation[],
  scannedAt: string,
): { findings: DeepFinding[]; timeline: TimelineEntry[]; oldestExposureDays?: number } {
  const byId = new Map<string, DeepFinding & { inCurrent: boolean }>();
  for (const obs of observations) {
    const id = findingIdentity(repo, obs.finding);
    let entry = byId.get(id);
    if (!entry) {
      entry = {
        finding: obs.finding,
        inCurrent: false,
        exposure: { status: "removed-but-in-history", commitShas: [], forks: [] },
      };
      byId.set(id, entry);
    }
    if (obs.source === "current") entry.inCurrent = true;
    if (obs.commitSha && !entry.exposure.commitShas.includes(obs.commitSha)) {
      entry.exposure.commitShas.push(obs.commitSha);
    }
    if (obs.commitDate) {
      if (!entry.exposure.firstSeen || obs.commitDate < entry.exposure.firstSeen) {
        entry.exposure.firstSeen = obs.commitDate;
      }
      if (!entry.exposure.lastSeenInHistory || obs.commitDate > entry.exposure.lastSeenInHistory) {
        entry.exposure.lastSeenInHistory = obs.commitDate;
      }
    }
    if (obs.source === "fork" && obs.fork && !entry.exposure.forks.includes(obs.fork)) {
      entry.exposure.forks.push(obs.fork);
    }
  }

  const findings: DeepFinding[] = [...byId.values()].map(({ inCurrent, ...rest }) => {
    const status: ExposureStatus = inCurrent
      ? "still-present"
      : rest.exposure.forks.length && !rest.exposure.commitShas.length
        ? "fork-copy"
        : "removed-but-in-history";
    const exposure: Exposure = {
      ...rest.exposure,
      status,
      daysExposed: rest.exposure.firstSeen
        ? daysBetween(rest.exposure.firstSeen, scannedAt)
        : undefined,
    };
    return { finding: rest.finding, exposure };
  });

  const sev = { critical: 0, warning: 1, info: 2 } as const;
  findings.sort(
    (a, b) =>
      sev[a.finding.severity] - sev[b.finding.severity] ||
      (a.exposure.firstSeen ?? "9999").localeCompare(b.exposure.firstSeen ?? "9999"),
  );

  const timeline: TimelineEntry[] = [];
  for (const { finding, exposure } of findings) {
    if (exposure.firstSeen) {
      timeline.push({
        date: exposure.firstSeen,
        kind: "first-seen",
        label: `${finding.type} first seen in ${finding.file} (commit ${exposure.commitShas[0]?.slice(0, 7) ?? "unknown"})`,
      });
    }
    if (exposure.status === "removed-but-in-history") {
      timeline.push({
        date: exposure.lastSeenInHistory ?? scannedAt,
        kind: "removed-but-in-history",
        label: `${finding.type} is gone from current files but still readable in git history — rotation is the real fix`,
      });
    }
    for (const fork of exposure.forks) {
      timeline.push({
        date: scannedAt,
        kind: "fork-copy",
        label: `Fork ${fork} carries a copy of ${finding.type} (${finding.file})`,
      });
    }
  }
  timeline.push({ date: scannedAt, kind: "scanned", label: "Deep scan run in your browser" });
  timeline.sort((a, b) => a.date.localeCompare(b.date));

  const oldest = findings
    .map((f) => f.exposure.daysExposed)
    .filter((d): d is number => typeof d === "number");
  return {
    findings,
    timeline,
    oldestExposureDays: oldest.length ? Math.max(...oldest) : undefined,
  };
}

/**
 * Transparent deep score: basic score, minus 20 per history-only critical
 * (cap −40) and 5 per finding copied into forks (cap −15). Floor 0.
 */
export function deepScore(currentScore: number, findings: DeepFinding[]): number {
  const historyOnly = findings.filter(
    (f) => f.exposure.status === "removed-but-in-history" && f.finding.severity === "critical",
  ).length;
  const forkCopies = findings.filter((f) => f.exposure.forks.length > 0).length;
  return Math.max(
    0,
    currentScore - Math.min(40, historyOnly * 20) - Math.min(15, forkCopies * 5),
  );
}

/** Which target agent files exist in a fork tree (pure, testable). */
export function forkTargetFiles(tree: TreeEntry[]): string[] {
  return selectTargetFiles(tree).selected.map((e) => e.path);
}

// ---------------------------------------------------------------------------
// GitHub fetching (browser; token optional, sent only to api.github.com)
// ---------------------------------------------------------------------------

type FetchFn = typeof fetch;

export interface DeepScanOptions {
  token?: string;
  /** Basic report already computed for this branch, to avoid re-scanning HEAD. */
  currentReport?: ScanReport;
  /** Current target-file paths from the basic scan, added to history candidates. */
  currentTargetPaths?: string[];
  onProgress?: (step: string) => void;
  now?: () => string;
}

interface CommitRef {
  sha: string;
  date: string;
}

export async function runDeepScan(
  ref: RepoRef,
  fetchFn: FetchFn = fetch,
  options: DeepScanOptions = {},
): Promise<DeepScanResult> {
  const token = options.token;
  const scannedAt = (options.now ?? (() => new Date().toISOString()))();
  const repoName = `${ref.owner}/${ref.repo}`;
  const notes: string[] = [];
  let apiCalls = 0;
  let rateLimited = false;

  const api = async (path: string): Promise<any> => {
    apiCalls++;
    let res: Response;
    try {
      res = await fetchFn(`https://api.github.com${path}`, {
        headers: {
          Accept: "application/vnd.github+json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
    } catch {
      throw new ScanError("network", "Could not reach GitHub. Check your connection and try again.");
    }
    if (res.status === 403 || res.status === 429) {
      rateLimited = true;
      throw new ScanError(
        "rate-limited",
        token
          ? "GitHub rate-limited this deep scan. Wait a few minutes and run it again — results below are partial."
          : "GitHub is rate-limiting free checks from your network (about 60 API calls/hour without sign-in). Deep scan uses many calls; sign in with Check my Git or wait and retry. Results below are partial.",
      );
    }
    if (res.status === 404) {
      throw new ScanError(
        "not-found",
        token
          ? `We could not open ${repoName} or that branch. Check the GitHub App's selected repositories and the branch name.`
          : `We could not find ${repoName} or that branch. It may be private, renamed, or deleted.`,
      );
    }
    if (!res.ok) throw new ScanError("github-error", `GitHub returned an error (${res.status}).`);
    return res.json();
  };

  const rawFile = async (
    owner: string,
    repo: string,
    path: string,
    atRef: string,
  ): Promise<string | null> => {
    const encoded = path.split("/").map(encodeURIComponent).join("/");
    const url = token
      ? `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encoded}?ref=${encodeURIComponent(atRef)}`
      : `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(atRef)}/${encoded}`;
    if (token) apiCalls++;
    let res: Response;
    try {
      res = await fetchFn(
        url,
        token
          ? { headers: { Accept: "application/vnd.github.raw+json", Authorization: `Bearer ${token}` } }
          : undefined,
      );
    } catch {
      return null;
    }
    if (res.status === 403 || res.status === 429) {
      rateLimited = true;
      return null;
    }
    if (!res.ok) return null;
    return res.text();
  };

  options.onProgress?.("Deep scan: finding the repo and branch…");
  const meta = await api(
    `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}`,
  );
  const branch = ref.branch ?? meta.default_branch ?? "main";
  const forksTotal = typeof meta.forks_count === "number" ? meta.forks_count : 0;

  // Current tree: target paths now + basic observations.
  options.onProgress?.(`Deep scan: listing agent files on ${branch}…`);
  const treeData = await api(
    `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
  );
  const tree: TreeEntry[] = Array.isArray(treeData.tree) ? treeData.tree : [];
  if (treeData.truncated) notes.push("GitHub truncated the file list; some agent files may be missed.");
  const currentPaths = forkTargetFiles(tree);

  const observations: Observation[] = [];
  let currentReport = options.currentReport;
  if (!currentReport) {
    const files = [];
    for (const path of currentPaths) {
      const content = await rawFile(ref.owner, ref.repo, path, branch);
      if (content !== null) files.push({ path, content, tracked: true });
    }
    currentReport = scanFiles(files, { repoName, scannedAt });
  }
  for (const finding of currentReport.findings) {
    observations.push({ finding, source: "current" });
  }

  // --- History -------------------------------------------------------------
  const candidatePaths = [
    ...new Set([
      ...currentPaths,
      ...(options.currentTargetPaths ?? []),
      ...HISTORY_CANDIDATE_PATHS,
    ]),
  ]
    .filter((p) => isTargetFile(p))
    .slice(0, DEEP_CAPS.maxPaths);
  if (candidatePaths.length >= DEEP_CAPS.maxPaths) {
    notes.push(`History checked for the first ${DEEP_CAPS.maxPaths} candidate agent-file paths (cap).`);
  }

  let commitsListed = 0;
  let historyFilesScanned = 0;
  let historyBudget = DEEP_CAPS.maxHistoryFiles;
  const perPathCap = Math.max(
    2,
    Math.floor(DEEP_CAPS.maxHistoryFiles / Math.max(1, candidatePaths.length)),
  );

  for (const path of candidatePaths) {
    if (rateLimited) break;
    options.onProgress?.(`Deep scan: history of ${path}…`);
    let commits: CommitRef[] = [];
    try {
      const data = await api(
        `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}/commits?sha=${encodeURIComponent(branch)}&path=${encodeURIComponent(path)}&per_page=${DEEP_CAPS.commitsPerPath}`,
      );
      commits = (Array.isArray(data) ? data : [])
        .map((c: any) => ({
          sha: String(c?.sha ?? ""),
          date: String(c?.commit?.author?.date ?? c?.commit?.committer?.date ?? ""),
        }))
        .filter((c: CommitRef) => c.sha && c.date);
    } catch (err) {
      if (err instanceof ScanError && err.kind === "rate-limited") {
        notes.push(err.message);
        break;
      }
      continue; // path never existed on this branch — normal
    }
    commitsListed += commits.length;
    if (commits.length >= DEEP_CAPS.commitsPerPath) {
      notes.push(
        `${path} has ${DEEP_CAPS.commitsPerPath}+ commits; oldest exposure may be earlier than shown.`,
      );
    }
    const selected = selectHistoricalCommits(commits, Math.min(perPathCap, historyBudget));
    for (const commit of selected) {
      if (historyBudget <= 0) break;
      const content = await rawFile(ref.owner, ref.repo, path, commit.sha);
      historyBudget--;
      if (content === null) continue;
      historyFilesScanned++;
      const report = scanFiles([{ path, content, tracked: true }], { repoName, scannedAt });
      for (const finding of report.findings) {
        if (finding.file !== path || finding.ruleId === "missing-gitignore") continue;
        observations.push({
          finding,
          source: "history",
          commitSha: commit.sha,
          commitDate: commit.date,
        });
      }
    }
  }
  if (historyBudget <= 0) {
    notes.push(
      `Historical versions capped at ${DEEP_CAPS.maxHistoryFiles} files scanned; older/other versions were sampled, not exhausted.`,
    );
  }

  // --- Forks ---------------------------------------------------------------
  const forksWithTargetFiles: ForkPresence[] = [];
  let forksChecked = 0;
  if (forksTotal > 0 && !rateLimited) {
    options.onProgress?.("Deep scan: checking forks for copies…");
    try {
      const forks = await api(
        `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}/forks?per_page=${DEEP_CAPS.maxForksListed}&sort=stargazers`,
      );
      const forkList = (Array.isArray(forks) ? forks : []).slice(0, DEEP_CAPS.maxForksChecked);
      if (forksTotal > forkList.length) {
        notes.push(
          `Forks: checked ${forkList.length} of ${forksTotal} (cap ${DEEP_CAPS.maxForksChecked}); unchecked forks may also carry copies.`,
        );
      }
      for (const fork of forkList) {
        if (rateLimited) break;
        const fullName = String(fork?.full_name ?? "");
        const [forkOwner, forkRepo] = fullName.split("/");
        const forkBranch = String(fork?.default_branch ?? "main");
        if (!forkOwner || !forkRepo) continue;
        forksChecked++;
        let forkTree: TreeEntry[] = [];
        try {
          const data = await api(
            `/repos/${encodeURIComponent(forkOwner)}/${encodeURIComponent(forkRepo)}/git/trees/${encodeURIComponent(forkBranch)}?recursive=1`,
          );
          forkTree = Array.isArray(data.tree) ? data.tree : [];
        } catch {
          continue;
        }
        const targets = forkTargetFiles(forkTree);
        if (!targets.length) continue;
        let findingCount = 0;
        let criticalCount = 0;
        for (const path of targets.slice(0, DEEP_CAPS.maxFilesPerFork)) {
          const content = await rawFile(forkOwner, forkRepo, path, forkBranch);
          if (content === null) continue;
          const report = scanFiles([{ path, content, tracked: true }], { repoName: fullName, scannedAt });
          for (const finding of report.findings) {
            if (finding.file !== path || finding.ruleId === "missing-gitignore") continue;
            findingCount++;
            if (finding.severity === "critical") criticalCount++;
            observations.push({ finding, source: "fork", fork: fullName });
          }
        }
        forksWithTargetFiles.push({
          fork: fullName,
          defaultBranch: forkBranch,
          targetFiles: targets,
          findings: findingCount,
          critical: criticalCount,
        });
      }
    } catch (err) {
      if (err instanceof ScanError && err.kind === "rate-limited") notes.push(err.message);
      else notes.push("Fork check could not be completed; treat fork exposure as unknown.");
    }
  } else if (forksTotal === 0) {
    notes.push("No forks reported by GitHub for this repo.");
  }

  if (!token) {
    notes.push(
      "Unauthenticated deep scan: GitHub allows about 60 API calls/hour per network. Sign in with Check my Git for a higher limit and private repos.",
    );
  }

  const merged = mergeObservations(repoName, observations, scannedAt);
  return {
    repo: repoName,
    branch,
    scannedAt,
    currentScore: currentReport.score,
    deepScore: deepScore(currentReport.score, merged.findings),
    findings: merged.findings,
    timeline: merged.timeline,
    oldestExposureDays: merged.oldestExposureDays,
    pathsQueried: candidatePaths.length,
    commitsListed,
    historyFilesScanned,
    forksTotal,
    forksChecked,
    forksWithTargetFiles,
    apiCalls,
    notes,
    partial: rateLimited || notes.some((n) => /cap|truncated|partial|unknown/i.test(n)),
  };
}
