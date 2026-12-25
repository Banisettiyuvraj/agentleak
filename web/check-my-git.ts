// Slice 3 "Check my Git": GitHub App device flow + all-repo scan logic.
//
// No backend, no client secret. The user access token lives ONLY in
// sessionStorage (cleared on tab close / sign out) and is sent ONLY to
// api.github.com. Device-flow endpoints are on github.com/login/* — if
// GitHub blocks those from browser CORS, we surface a clear error and the
// documented fallback is a tiny token-exchange worker (see README/docs).
// We never fake a successful sign-in.

import { scanFiles, type ScanReport } from "../src/scanner.ts";
import { fetchRepoAgentFiles, type FetchResult } from "./github.ts";

type FetchFn = typeof fetch;

export type AuthErrorKind =
  | "not-configured"
  | "cors-or-network"
  | "expired"
  | "denied"
  | "github-error";

export class AuthError extends Error {
  kind: AuthErrorKind;
  constructor(kind: AuthErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

const CORS_MESSAGE =
  "GitHub blocked the sign-in request from your browser (this can happen with device-flow sign-in on a static site). " +
  "Your token was not created and nothing was sent to us. The public-repo check above still works. " +
  "Fix in progress: a small token-exchange helper on our own hosting (see docs/github-app-setup.md).";

async function postJson(url: string, body: Record<string, string>, fetchFn: FetchFn): Promise<any> {
  let res: Response;
  try {
    res = await fetchFn(url, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    // TypeError here is what a CORS block looks like in browsers.
    throw new AuthError("cors-or-network", CORS_MESSAGE);
  }
  let data: any = {};
  try {
    data = await res.json();
  } catch {
    /* non-JSON error body */
  }
  return { status: res.status, data };
}

export interface DeviceCode {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  expiresInSec: number;
  intervalSec: number;
}

export async function requestDeviceCode(clientId: string, fetchFn: FetchFn = fetch): Promise<DeviceCode> {
  if (!clientId.trim()) {
    throw new AuthError("not-configured", "Check my Git is not configured yet (no GitHub App Client ID).");
  }
  const { status, data } = await postJson(
    "https://github.com/login/device/code",
    { client_id: clientId },
    fetchFn,
  );
  if (status !== 200 || !data.device_code || !data.user_code) {
    throw new AuthError(
      "github-error",
      `GitHub could not start sign-in (${data.error ?? status}). Check the GitHub App has device flow enabled, then try again.`,
    );
  }
  return {
    deviceCode: data.device_code,
    userCode: data.user_code,
    verificationUri: data.verification_uri ?? "https://github.com/login/device",
    expiresInSec: Number(data.expires_in ?? 900),
    intervalSec: Math.max(1, Number(data.interval ?? 5)),
  };
}

export interface PollOptions {
  clientId: string;
  deviceCode: string;
  intervalSec: number;
  expiresInSec: number;
  fetchFn?: FetchFn;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  onWaiting?: (secondsLeft: number) => void;
  /** Return false to cancel polling (e.g. user clicked Cancel). */
  shouldContinue?: () => boolean;
}

/** Device-flow polling state machine: pending -> slow_down -> token/expired/denied. */
export async function pollForToken(opts: PollOptions): Promise<string> {
  const fetchFn = opts.fetchFn ?? fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const now = opts.now ?? Date.now;
  let intervalSec = Math.max(1, opts.intervalSec);
  const deadline = now() + opts.expiresInSec * 1000;

  for (;;) {
    if (opts.shouldContinue && !opts.shouldContinue()) {
      throw new AuthError("denied", "Sign-in cancelled. No token was created.");
    }
    if (now() >= deadline) {
      throw new AuthError("expired", "That sign-in code expired. Start again to get a fresh code.");
    }
    opts.onWaiting?.(Math.max(0, Math.round((deadline - now()) / 1000)));
    await sleep(intervalSec * 1000);

    const { data } = await postJson(
      "https://github.com/login/oauth/access_token",
      {
        client_id: opts.clientId,
        device_code: opts.deviceCode,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      },
      fetchFn,
    );

    if (data.access_token) return String(data.access_token);
    switch (data.error) {
      case "authorization_pending":
        continue;
      case "slow_down":
        intervalSec += 5;
        continue;
      case "expired_token":
        throw new AuthError("expired", "That sign-in code expired. Start again to get a fresh code.");
      case "access_denied":
        throw new AuthError("denied", "You declined the GitHub authorization. No token was created.");
      default:
        throw new AuthError(
          "github-error",
          `GitHub sign-in failed (${data.error ?? "unknown error"}). Try again.`,
        );
    }
  }
}

// ---------------------------------------------------------------------------
// Token storage: sessionStorage only, never localStorage/cookies/server.
// ---------------------------------------------------------------------------

export const TOKEN_KEY = "agentleak_gh_token";

export function saveToken(token: string, storage: Storage = sessionStorage): void {
  storage.setItem(TOKEN_KEY, token);
}
export function loadToken(storage: Storage = sessionStorage): string | null {
  return storage.getItem(TOKEN_KEY);
}
export function clearToken(storage: Storage = sessionStorage): void {
  storage.removeItem(TOKEN_KEY);
}

// ---------------------------------------------------------------------------
// Installations + repos
// ---------------------------------------------------------------------------

export interface AccountRepo {
  id: number;
  owner: string;
  name: string;
  fullName: string;
  isPrivate: boolean;
  defaultBranch: string;
  htmlUrl: string;
  installationId: number;
}

async function apiJson(path: string, token: string, fetchFn: FetchFn): Promise<any> {
  let res: Response;
  try {
    res = await fetchFn(`https://api.github.com${path}`, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });
  } catch {
    throw new AuthError("cors-or-network", "Could not reach GitHub's API. Check your connection and try again.");
  }
  if (res.status === 401) {
    throw new AuthError("expired", "Your GitHub sign-in expired or was revoked. Sign in again.");
  }
  if (res.status === 403 || res.status === 429) {
    throw new AuthError("github-error", "GitHub is rate-limiting requests right now. Wait a few minutes and try again.");
  }
  if (!res.ok) {
    throw new AuthError("github-error", `GitHub returned an error (${res.status}). Try again in a minute.`);
  }
  return res.json();
}

export async function fetchAccountLogin(token: string, fetchFn: FetchFn = fetch): Promise<string> {
  const me = await apiJson("/user", token, fetchFn);
  return String(me.login ?? "");
}

/** All repos the user granted the GitHub App access to, across installations. */
export async function listAccessibleRepos(token: string, fetchFn: FetchFn = fetch): Promise<AccountRepo[]> {
  const installs = await apiJson("/user/installations?per_page=100", token, fetchFn);
  const list: any[] = Array.isArray(installs.installations) ? installs.installations : [];
  const repos: AccountRepo[] = [];
  const seen = new Set<number>();
  for (const inst of list) {
    // First 100 repos per installation in this slice; note in UI if capped.
    const data = await apiJson(
      `/user/installations/${inst.id}/repositories?per_page=100`,
      token,
      fetchFn,
    );
    for (const r of data.repositories ?? []) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      repos.push({
        id: r.id,
        owner: r.owner?.login ?? String(r.full_name ?? "").split("/")[0],
        name: r.name,
        fullName: r.full_name,
        isPrivate: Boolean(r.private),
        defaultBranch: r.default_branch ?? "main",
        htmlUrl: r.html_url,
        installationId: inst.id,
      });
    }
  }
  return repos.sort((a, b) => a.fullName.localeCompare(b.fullName));
}

// ---------------------------------------------------------------------------
// Account scan + ranking
// ---------------------------------------------------------------------------

export interface RepoScanResult {
  repo: AccountRepo;
  report?: ScanReport;
  fetched?: FetchResult;
  error?: string;
}

export const MAX_ACCOUNT_REPOS = 50;

export async function scanAccountRepos(
  repos: AccountRepo[],
  token: string,
  fetchFn: FetchFn = fetch,
  onProgress?: (done: number, total: number, repo: AccountRepo) => void,
): Promise<RepoScanResult[]> {
  const selected = repos.slice(0, MAX_ACCOUNT_REPOS);
  const results: RepoScanResult[] = [];
  for (const [i, repo] of selected.entries()) {
    onProgress?.(i, selected.length, repo);
    try {
      const fetched = await fetchRepoAgentFiles(
        { owner: repo.owner, repo: repo.name, branch: repo.defaultBranch },
        fetchFn,
        undefined,
        { token },
      );
      const report = scanFiles(fetched.files, { repoName: repo.fullName });
      results.push({ repo, report, fetched });
    } catch (err) {
      results.push({
        repo,
        error: err instanceof Error ? err.message : "Scan failed for this repo.",
      });
    }
  }
  onProgress?.(selected.length, selected.length, selected[selected.length - 1]);
  return rankResults(results);
}

/** Worst first: lowest score, then most criticals. Errors last. */
export function rankResults(results: RepoScanResult[]): RepoScanResult[] {
  return [...results].sort((a, b) => {
    if (!a.report && !b.report) return a.repo.fullName.localeCompare(b.repo.fullName);
    if (!a.report) return 1;
    if (!b.report) return -1;
    if (a.report.score !== b.report.score) return a.report.score - b.report.score;
    if (a.report.counts.critical !== b.report.counts.critical) {
      return b.report.counts.critical - a.report.counts.critical;
    }
    return a.repo.fullName.localeCompare(b.repo.fullName);
  });
}

export interface AccountSummary {
  total: number;
  critical: number;
  warning: number;
  clean: number;
  errors: number;
  exposedSecrets: number;
  /** Basic scan has no history, so oldest exposure is honestly unknown. */
  oldestExposureDays: number | null;
  fixFirst: string | null;
}

export function summarizeAccount(results: RepoScanResult[]): AccountSummary {
  const summary: AccountSummary = {
    total: results.length,
    critical: 0,
    warning: 0,
    clean: 0,
    errors: 0,
    exposedSecrets: 0,
    oldestExposureDays: null,
    fixFirst: null,
  };
  for (const r of results) {
    if (!r.report) {
      summary.errors++;
      continue;
    }
    if (r.report.verdict === "Critical") summary.critical++;
    else if (r.report.verdict === "Warning") summary.warning++;
    else summary.clean++;
    summary.exposedSecrets += r.report.findings.filter(
      (f) => f.category === "secret" || f.category === "command-secret",
    ).length;
  }
  const ranked = rankResults(results);
  const worst = ranked.find((r) => r.report && r.report.verdict !== "Clean");
  summary.fixFirst = worst ? worst.repo.fullName : null;
  return summary;
}
