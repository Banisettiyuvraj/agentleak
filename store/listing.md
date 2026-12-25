# Chrome Web Store listing — AgentLeak v0.4.0 (copy-paste ready)

## Name (≤45 chars)

```
AgentLeak — Check leaks in your Git
```
(35 characters. Manifest name "AgentLeak — Check leaks" is 23 chars; either is valid — use the listing name above in the dashboard, they need not match exactly, but keep them close to avoid review confusion. Safer: use manifest name verbatim if reviewer flags mismatch.)

## Short description / summary (≤132 chars)

```
One click on any GitHub repo: check if your AI coding agent leaked a password or API key into committed config files.
```
(117 characters.)

## Detailed description

```
Your AI coding agent may have leaked your keys.

Claude Code, Cursor, Codex, Copilot and other AI coding agents save approved commands and configuration into repo files like .claude/settings.local.json, .cursor/mcp.json, .mcp.json and CLAUDE.md. If an approved command contained a password, API key or connection string, the secret was saved with it — and those files get committed to GitHub, where anyone can read them.

AgentLeak adds a "Check leaks" button to GitHub repository pages. One click opens an analysed report in the side panel, in simple English:

• What happened — which file, which kind of secret (always redacted, never shown)
• How bad it is — a 0–100 risk score and a Critical / Warning / Clean verdict
• Do this now — ordered fix steps, starting with rotating the exposed key
• Fix it with your AI — a ready prompt you can copy into Claude Code, Cursor, Codex or another AI CLI to clean the repo for you

You can also scan a local project folder before you commit, so leaks are caught before they ever reach GitHub.

WHAT IT CHECKS
Agent config and instruction files: .claude/, .cursor/, .codex/, .mcp.json, CLAUDE.md, AGENTS.md, MCP server settings, approved shell commands, environment blocks and connection strings — including human passwords typed inside commands, which format-based secret scanners often miss. It also flags risky agent settings such as allow-all permissions and unpinned MCP servers.

PRIVACY BY DESIGN
• The scan runs locally in your browser. There is no AgentLeak server receiving your code.
• Secret values are never stored, sent to us, printed, or included in reports and fix prompts — findings are redacted.
• Read-only: AgentLeak never writes to your repositories and does not use your GitHub login session.
• Narrow permissions: github.com plus GitHub's public API/file hosts only. No all-sites access, no analytics, no account needed.
• Open source (MIT): https://github.com/Banisettiyuvraj/agentleak

FREE, WITH AN OPTIONAL LIFETIME PLAN
The extension check, critical findings, fix steps and fix prompt are free — critical findings are never paywalled. Deep history/fork scans, closure proof receipts and monitoring live on the AgentLeak website with 5 free uses each; a one-time lifetime plan (no subscription) is planned. Nothing in this extension requires payment.

HONEST LIMITS
• Public repositories only in the extension. Private repos are covered by "Check my Git" sign-in on the website: https://banisettiyuvraj.github.io/agentleak/#check-my-git
• Basic scan checks current agent files on the default branch. Git-history and fork deep scans are on the website.
• A clean result means no leaks were found in the files checked — it is not a guarantee that a repo is safe.
• Unauthenticated GitHub API limits apply (about 60 checks/hour per IP).

HOW IT WORKS
1. Install AgentLeak and pin it.
2. Open any public GitHub repository — it is detected automatically.
3. Click "Check leaks" and read the report. If something leaked, rotate the key first, then hand the fix prompt to your AI agent and re-check.

Website: https://banisettiyuvraj.github.io/agentleak/
Support: https://github.com/Banisettiyuvraj/agentleak/issues
```

## Dashboard fields

| Field | Value |
| --- | --- |
| Category | Developer Tools |
| Language | English |
| Homepage URL | https://banisettiyuvraj.github.io/agentleak/ |
| Support URL | https://github.com/Banisettiyuvraj/agentleak/issues |
| Privacy policy URL | https://banisettiyuvraj.github.io/agentleak/privacy.html |
| Official URL (optional, needs domain verification) | leave blank until Student Pack domain is claimed + verified in Search Console |
| Mature content | No |
| In-app purchases | No (extension itself has no purchases; lifetime plan is a future website purchase — if dashboard asks about the item overall, answer per current state: no) |

## Single-purpose statement (dashboard "Single purpose" field)

```
AgentLeak has one purpose: detecting secrets that AI coding agents leaked into committed GitHub repository config files, and showing the user a redacted report with fix steps. Every feature (repo-page button, side-panel report, local folder scan, fix prompt) serves that single purpose.
```

## Assets in this pack

- `screenshot-1-clean-report.png` … `screenshot-4-folder-scan.png` — 1280×800, synthetic sample data, labelled "Sample"
- `promo-tile-440x280.png` — small promo tile
- `marquee-1400x560.png` — marquee promo tile (optional)
- Icons 16/32/48/128 ship inside the zip (`extension/icons/`, generated by `npm run icons`)
- Package: `agentleak-extension.zip` from `npm run build:extension`
