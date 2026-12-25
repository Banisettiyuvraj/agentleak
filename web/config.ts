// AgentLeak web configuration.
//
// TODO(Yuvii): create the GitHub App (see docs/github-app-setup.md), then
// paste its public Client ID and app slug below. The Client ID is public
// by design for device flow — it is NOT a secret. Never put a client
// secret or private key in this file or anywhere in this repo.
//
// While these are empty, the site shows an honest "Check my Git launching
// soon" state and the public-repo scan keeps working.

export const GITHUB_APP_CLIENT_ID = "";
export const GITHUB_APP_SLUG = "";

export const SITE_URL = "https://jarvuuy-max.github.io/agentleak/";
export const REPO_URL = "https://github.com/jarvuuy-max/agentleak";

export function isCheckMyGitConfigured(): boolean {
  return GITHUB_APP_CLIENT_ID.trim().length > 0;
}

export function githubAppInstallUrl(): string | null {
  return GITHUB_APP_SLUG.trim()
    ? `https://github.com/apps/${encodeURIComponent(GITHUB_APP_SLUG.trim())}/installations/new`
    : null;
}
