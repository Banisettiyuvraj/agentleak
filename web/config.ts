// AgentLeak web configuration.
//
// GitHub App "AgentLeakScan" created by Yuvii on 2026-12-26 (the name
// "AgentLeak" was already taken on GitHub). The Client ID below is public
// by design for device flow — it is NOT a secret. Never put a client
// secret or private key in this file or anywhere in this repo.
// Remaining: install the app on selected repos + live device-flow test
// (CORS behaviour of GitHub's device endpoints is still unverified).

export const GITHUB_APP_CLIENT_ID = "Iv23liQhj70ot1JMKZZb";
export const GITHUB_APP_SLUG = "agentleakscan";

export const SITE_URL = "https://banisettiyuvraj.github.io/agentleak/";
export const REPO_URL = "https://github.com/Banisettiyuvraj/agentleak";

// ---------------------------------------------------------------------------
// Payments (Slice 5 groundwork). See docs/payments-setup.md.
//
// TODO(Yuvii): pick a merchant-of-record provider (recommendation: Dodo
// Payments), create the Lifetime product there, then paste ONLY the public
// checkout URL / product ID below. NEVER put a provider secret key, webhook
// secret, or API key in this file or anywhere in this repo — those belong in
// a future backend's environment variables only.
//
// While CHECKOUT_URL is empty, pricing shows an honest "Lifetime launching
// soon — join waitlist" state. No fake checkout, no fake entitlement.
export const PAYMENT_PROVIDER = ""; // e.g. "Dodo Payments" once chosen
export const CHECKOUT_URL = ""; // public hosted-checkout URL from provider
export const PAYMENT_PRODUCT_ID = ""; // public product id, if provider uses one
export const WAITLIST_EMAIL = ""; // optional public email for waitlist mailto

export function isCheckoutConfigured(): boolean {
  return /^https:\/\//.test(CHECKOUT_URL.trim());
}

export function isCheckMyGitConfigured(): boolean {
  return GITHUB_APP_CLIENT_ID.trim().length > 0;
}

export function githubAppInstallUrl(): string | null {
  return GITHUB_APP_SLUG.trim()
    ? `https://github.com/apps/${encodeURIComponent(GITHUB_APP_SLUG.trim())}/installations/new`
    : null;
}
