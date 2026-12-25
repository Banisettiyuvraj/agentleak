# Privacy practices tab — exact answers (AgentLeak v0.4.0)

Privacy policy URL: https://banisettiyuvraj.github.io/agentleak/privacy.html

## Single purpose

```
Detecting secrets that AI coding agents leaked into committed GitHub repository config files, and showing a redacted report with fix steps.
```

## Permission justifications (one box per permission in the dashboard)

**Host permission `https://github.com/*`**
```
The content script runs only on github.com repository pages. It reads the repository owner/name from the page URL, shows a "Check leaks" button, and reports the detected repository to the side panel so the user does not have to type it. It does not read page content, form data, cookies, or the user's GitHub login session.
```

**Host permission `https://api.github.com/*`**
```
When the user clicks "Check leaks", the extension asks GitHub's public API for the repository's file tree to find AI-agent config files (for example .claude/settings.local.json, .mcp.json, CLAUDE.md). Only the file list is requested; scanning happens locally in the browser.
```

**Host permission `https://raw.githubusercontent.com/*`**
```
Downloads the contents of the public agent config files found via the API so they can be scanned locally in the browser. Files are never uploaded anywhere; secret values found are redacted in the report and never stored or transmitted.
```

**Permission `sidePanel`**
```
Displays the analysed leak report (score, redacted findings, fix steps, fix prompt) in Chrome's side panel next to the repository page.
```

**Permission `storage`**
```
Stores three small values locally: the currently detected repository name (session storage, cleared when leaving repo pages), the user's light/dark theme choice, and nothing else. No browsing history, no personal data, no secret values are stored.
```

**Remote code**
```
No, I am not using remote code. All JavaScript is bundled in the extension package; nothing is fetched and executed at runtime. The only network requests are to GitHub's public API/file hosts to fetch the public files the user asked to scan.
```

## Data-use disclosure form

Data types collected — **check NONE of the categories** (personally identifiable info, health, financial, authentication, personal communications, location, web history, user activity, website content):

Why "website content" is not checked: the extension downloads public repository files the user explicitly asks to scan, processes them locally, and transmits nothing to the developer or any third party. It does not collect, store, or share user data. If a reviewer questions this, the explanation to give:

```
The extension fetches public files from GitHub at the user's explicit request and scans them locally in the browser. No data is collected by, transmitted to, or stored by the developer. Findings are shown redacted; secret values are never stored or sent anywhere.
```

Certifications — check all three (all true):
- ☑ I do not sell or transfer user data to third parties, outside of the approved use cases
- ☑ I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- ☑ I do not use or transfer user data to determine creditworthiness or for lending purposes

## Facts backing these answers (verify before submitting)

- No analytics, no telemetry, no account, no AgentLeak server.
- Network calls only to `api.github.com` / `raw.githubusercontent.com`, only after user clicks Check leaks (folder scan makes zero network calls).
- `chrome.storage` keys: detected repo (session), theme (local). No secret values ever written.
- Manifest permissions: `sidePanel`, `storage`; hosts: github.com, api.github.com, raw.githubusercontent.com. No `<all_urls>`, no `tabs`, no `cookies`, no `webRequest`.
- Privacy policy page covers extension behaviour explicitly and is live.
