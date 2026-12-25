// Detect owner/repo from a github.com URL. Pure logic, unit-tested.
// Returns null for non-repo pages (home, settings, explore, org pages...).

import type { RepoRef } from "../../web/github.ts";

const RESERVED_OWNERS = new Set([
  "settings", "explore", "notifications", "pulls", "issues", "marketplace",
  "topics", "collections", "events", "sponsors", "login", "join", "search",
  "new", "organizations", "orgs", "users", "features", "pricing", "about",
  "apps", "codespaces", "dashboard", "account", "admin", "security",
]);

const NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;

export function repoFromUrl(rawUrl: string): RepoRef | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (url.hostname !== "github.com") return null;
  const parts = url.pathname.split("/").filter(Boolean).map((p) => {
    try { return decodeURIComponent(p); } catch { return p; }
  });
  if (parts.length < 2) return null;
  const [owner, repoRaw] = parts;
  if (RESERVED_OWNERS.has(owner.toLowerCase())) return null;
  const repo = repoRaw.replace(/\.git$/i, "");
  if (!NAME.test(owner) || !NAME.test(repo) || repo === "." || repo === "..") return null;
  let branch: string | undefined;
  if (parts[2] === "tree" && parts[3]) branch = parts.slice(3).join("/");
  return { owner, repo, branch };
}
