// Browser-side GitHub fetching for the public-repo scan (Slice 1).
// Unauthenticated api.github.com + raw.githubusercontent.com only.
// Only target agent files are downloaded; scanning happens locally.

import { isTargetFile, type ScanFile } from "../src/scanner.ts";

export interface RepoRef {
  owner: string;
  repo: string;
  branch?: string;
}

export type ScanErrorKind =
  | "invalid-url"
  | "not-found"
  | "rate-limited"
  | "network"
  | "github-error";

export class ScanError extends Error {
  kind: ScanErrorKind;
  constructor(kind: ScanErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

const OWNER_REPO = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;

/** Accept "owner/repo", full github.com URLs, .git suffix, /tree/<branch>. */
export function parseRepoInput(input: string): RepoRef {
  const raw = input.trim();
  if (!raw) {
    throw new ScanError("invalid-url", "Paste a public GitHub repo URL first, like github.com/owner/repo.");
  }
  let path = raw;
  let branch: string | undefined;

  if (/^https?:\/\//i.test(raw) || /^github\.com\//i.test(raw)) {
    let url: URL;
    try {
      url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    } catch {
      throw new ScanError("invalid-url", "That does not look like a valid URL. Try github.com/owner/repo.");
    }
    if (!/(^|\.)github\.com$/i.test(url.hostname)) {
      throw new ScanError("invalid-url", "Only github.com repos work here for now. Paste a public GitHub repo URL.");
    }
    path = url.pathname.replace(/^\/+/, "");
  }

  const parts = path.split("/").filter(Boolean);
  if (parts.length < 2) {
    throw new ScanError("invalid-url", "We need owner and repo, like Banisettiyuvraj/agentleak.");
  }
  const owner = decodeURIComponent(parts[0]);
  const repo = decodeURIComponent(parts[1]).replace(/\.git$/i, "");
  if (parts[2] === "tree" && parts[3]) {
    branch = parts.slice(3).map(decodeURIComponent).join("/");
  }
  if (!OWNER_REPO.test(owner) || !OWNER_REPO.test(repo) || repo === "." || repo === "..") {
    throw new ScanError("invalid-url", "That owner/repo name looks invalid. Check the URL and try again.");
  }
  return { owner, repo, branch };
}

export interface TreeEntry {
  path: string;
  type: string;
  size?: number;
}

export const MAX_FILES = 60;
export const MAX_FILE_BYTES = 512 * 1024;

export function selectTargetFiles(tree: TreeEntry[]): { selected: TreeEntry[]; skippedLarge: number } {
  const targets = tree.filter((e) => e.type === "blob" && isTargetFile(e.path));
  const selected: TreeEntry[] = [];
  let skippedLarge = 0;
  for (const entry of targets) {
    if ((entry.size ?? 0) > MAX_FILE_BYTES) {
      skippedLarge++;
      continue;
    }
    if (selected.length < MAX_FILES) selected.push(entry);
  }
  return { selected, skippedLarge };
}

export interface FetchResult {
  files: ScanFile[];
  branch: string;
  truncated: boolean;
  skippedLarge: number;
  targetCount: number;
}

type FetchFn = typeof fetch;

function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

export interface FetchOptions {
  /** GitHub App user token (Check my Git). Sent only to api.github.com. */
  token?: string;
}

async function githubJson(url: string, fetchFn: FetchFn, ref: RepoRef, token?: string): Promise<any> {
  let res: Response;
  try {
    res = await fetchFn(url, {
      headers: {
        Accept: "application/vnd.github+json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch {
    throw new ScanError("network", "Could not reach GitHub. Check your internet connection and try again.");
  }
  if (res.status === 404) {
    throw new ScanError(
      "not-found",
      token
        ? `We could not open ${ref.owner}/${ref.repo}. The GitHub App may not have access to it — check the selected repositories in the app installation.`
        : `We could not find ${ref.owner}/${ref.repo}. It may be private, renamed, or deleted. This free check works on public repos only — sign in with Check my Git for private repos.`,
    );
  }
  if (res.status === 403 || res.status === 429) {
    throw new ScanError(
      "rate-limited",
      "GitHub is rate-limiting free checks from your network right now (about 60 per hour without sign-in). Wait a few minutes and try again.",
    );
  }
  if (!res.ok) {
    throw new ScanError("github-error", `GitHub returned an error (${res.status}). Try again in a minute.`);
  }
  return res.json();
}

export async function fetchRepoAgentFiles(
  ref: RepoRef,
  fetchFn: FetchFn = fetch,
  onProgress?: (step: string) => void,
  options: FetchOptions = {},
): Promise<FetchResult> {
  const token = options.token;
  const { owner, repo } = ref;
  onProgress?.("Finding the repo on GitHub…");
  const meta = await githubJson(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
    fetchFn,
    ref,
    token,
  );
  const branch = ref.branch ?? meta.default_branch ?? "main";

  onProgress?.("Listing files, looking for agent config…");
  const treeData = await githubJson(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    fetchFn,
    ref,
    token,
  );
  const tree: TreeEntry[] = Array.isArray(treeData.tree) ? treeData.tree : [];
  const { selected, skippedLarge } = selectTargetFiles(tree);

  onProgress?.(
    selected.length
      ? `Downloading ${selected.length} agent file${selected.length > 1 ? "s" : ""} to scan in your browser…`
      : "No agent files found. Preparing your report…",
  );

  const files: ScanFile[] = [];
  for (const entry of selected) {
    // Public: raw host. Signed-in (private included): Contents API with the
    // token, which never goes to the raw host.
    const url = token
      ? `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodePath(entry.path)}?ref=${encodeURIComponent(branch)}`
      : `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodePath(branch)}/${encodePath(entry.path)}`;
    let res: Response;
    try {
      res = await fetchFn(
        url,
        token
          ? {
              headers: {
                Accept: "application/vnd.github.raw+json",
                Authorization: `Bearer ${token}`,
              },
            }
          : undefined,
      );
    } catch {
      throw new ScanError("network", "Could not download repo files from GitHub. Check your connection and try again.");
    }
    if (res.status === 403 || res.status === 429) {
      throw new ScanError("rate-limited", "GitHub is rate-limiting downloads right now. Wait a few minutes and try again.");
    }
    if (!res.ok) continue; // file vanished between listing and fetch; skip it
    files.push({ path: entry.path, content: await res.text(), tracked: true });
  }

  return {
    files,
    branch,
    truncated: Boolean(treeData.truncated),
    skippedLarge,
    targetCount: selected.length,
  };
}
