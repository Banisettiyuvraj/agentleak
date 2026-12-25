# GitHub App setup for "Check my Git" (Slice 3)

Exact steps for Yuvii. Takes about 5 minutes. No secret is ever pasted into
chat or committed — the Client ID below is public by design.

## 1. Create the GitHub App

1. Open https://github.com/settings/apps/new (logged in as `jarvuuy-max`).
2. **GitHub App name:** `AgentLeak` (if taken, try `AgentLeak by jarvuuy` —
   note the final name; its slug goes in config).
3. **Homepage URL:** `https://jarvuuy-max.github.io/agentleak/`
   (change later to the Student Pack custom domain).
4. **Callback URL:** leave empty.
5. **Request user authorization (OAuth) during installation:** leave unchecked.
6. **Enable Device Flow:** ✅ check this box. (This is what lets the static
   site sign users in with a code, no backend, no client secret.)
7. **Webhook:** uncheck **Active** (no webhook in this slice).
8. **Repository permissions:**
   - **Contents:** Read-only
   - **Metadata:** Read-only (auto-selected)
   - Everything else: No access.
9. **Account permissions:** none.
10. **Where can this GitHub App be installed?** → **Any account**
    (so other users can install it on their repos later).
11. Click **Create GitHub App**.

## 2. Copy the public Client ID into the site config

1. On the app page, copy the **Client ID** (looks like `Iv1....` or `Iv23...`).
   Do **not** generate or copy a client secret / private key — we don't use them.
2. Open `web/config.ts` in this repo and set:
   ```ts
   export const GITHUB_APP_CLIENT_ID = "Iv1.xxxxxxxxxxxxxxxx";
   export const GITHUB_APP_SLUG = "agentleak"; // from the app URL: github.com/apps/<slug>
   ```
3. Commit + push. GitHub Pages redeploys; "Check my Git" switches from
   *launching soon* to live sign-in automatically.

## 3. Install it on your repos and test

1. Open `https://github.com/apps/<slug>/installations/new`
2. Choose **Only select repositories**, pick a few (include one private),
   click **Install**.
3. Open https://jarvuuy-max.github.io/agentleak/#check-my-git
4. **Sign in with GitHub** → enter the code at github.com/login/device →
   approve.
5. Your selected repos should list. **Check selected repos** → summary
   ranked worst-first → click a repo for its full report.
6. **Sign out** clears the token from the tab.

## If sign-in is blocked in the browser (CORS)

GitHub's device-flow endpoints (`github.com/login/device/code`,
`github.com/login/oauth/access_token`) may not send CORS headers, in which
case the browser blocks the static site from calling them. The site detects
this and shows a clear error — it does not fake success.

Fallback (planned, small): a tiny token-exchange worker on Student Pack
hosting (Azure/Heroku credit) with two endpoints that forward the device
code request and token poll to GitHub and return JSON with CORS headers.
It stores nothing, sees no repo data, and holds no secret (device flow
needs only the public Client ID). The API calls themselves
(`api.github.com`) already support CORS and stay direct from the browser.

## Revoke / change access

- Selected repos: https://github.com/settings/installations → AgentLeak →
  Configure.
- Full removal: same page → Uninstall. Tokens stop working immediately.
