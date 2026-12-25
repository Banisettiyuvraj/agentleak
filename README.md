# AgentLeak

**Check your Git for secrets your AI coding agent leaked.**

Coding agents (Claude Code, Cursor, Codex, Copilot, Gemini CLI) save approved
commands and config into repo files like `.claude/settings.local.json`,
`.mcp.json`, and `CLAUDE.md`. If a command contained a password or API key,
the secret is saved with it — and those files get committed to GitHub.

General secret scanners miss many of these, especially human passwords inside
shell commands. AgentLeak is built for exactly that surface:

> **Discover → Close → Prove**
> Find the leak, get a simple-English analysed report per repo, hand a ready
> fix prompt to your AI CLI, re-check, and keep proof of closure.

## Status: Slice 7 (all slices 0–7 built; activations pending — see below)

**Website redesign (26 Dec 2026):** light warm-paper/coral/teal theme
(#FAF6EE / #FF5A3C / #0C7C74, ink #14181D), sticky header, bold hero with
labelled sample report card, surface/tool grid with Free and 5-free-use
badges, 3-step how-it-works, fix-with-AI feature section, 2-card pricing,
FAQ, dark CTA/footer. Original design (structure inspired by modern
tool-landing pages); all functionality and element IDs preserved, legal/SEO
pages share the same stylesheet. **Dark mode:** header toggle on every page,
defaults to the OS `prefers-color-scheme`, explicit choice persists in
`localStorage` (`agentleak-theme`), inline head script prevents theme flash;
deep plum-charcoal palette (`#121016`) with coral/teal kept, via CSS
variables in `web/styles.css` + shared `web/theme.ts`.

The scanner engine (Slice 0) plus a static website (Slice 1): paste a
public GitHub repo URL, agent files are fetched from GitHub and scanned
**in your browser**, and you get a simple-English analysed report, a
"Fix it with your AI" prompt, and a share block. No backend, no sign-in,
secrets never leave your device. Slice 2 adds a Chrome extension (Manifest
V3, side panel): a "Check leaks" button on GitHub repo pages, the same
analysed report and fix prompt, and a local-folder check before you commit.
Slice 3 adds "Check my Git": GitHub App device-flow sign-in (no backend,
no client secret), scan all selected repos including private, account
summary ranked worst-first. **GitHub App `AgentLeakScan` created 26 Dec 2026** (`AgentLeak` was taken;
slug `agentleakscan`) and its public Client ID is set in `web/config.ts`.
**Pending:** install the app on selected repos and run the live device-flow
test. Setup/status steps:
[docs/github-app-setup.md](docs/github-app-setup.md). Note: GitHub's
device-flow endpoints may block browser CORS; the site detects that and
shows a clear error, with a tiny token-exchange worker on Student Pack
hosting as the documented fallback. Slice 4 adds local-first closure +
proof on the static site: provider rotation checklists per finding,
before/after re-check comparison, downloadable proof receipt
(HTML/print-to-PDF + JSON, SHA-256 report hash, honest scope wording),
saved-report library with score trend, display-only 5-use metering, and a
post-clean testimonial draft form. There is still no account backend:
checklist/library/metering/testimonial data stays in the browser's
localStorage, with redacted metadata only and never secret values.
Metering does **not** block closure or receipts. Slice 5 adds payments
**groundwork** (no payment account chosen yet, checkout not open): full
pricing section (free-for-good / 5 free uses each / Lifetime $29, $19 launch
for first 500, India ₹999 later, criticals never paywalled, refund policy
stated plainly), waitlist CTA while `CHECKOUT_URL` in `web/config.ts` is
empty, display-only license-key entry stub (checks shape, unlocks nothing —
real entitlement must be verified server-side), Terms/Privacy/Refund pages,
and a merchant-of-record comparison with setup steps in
[docs/payments-setup.md](docs/payments-setup.md) (recommendation: Dodo
Payments; Paddle fallback; Lemon Squeezy closed to new sellers Nov 2026).
Slice 6 adds client-side **deep scan + monitoring groundwork + agency
portfolio**: from any report, deep scan checks git history of agent files
(commits touching candidate paths, sampled historical versions scanned,
exposure timeline with first-seen/days-exposed, still-present vs
removed-but-in-history badges), fork copies (fork trees inspected, target
files scanned), and an optional branch; caps are explicit (16 paths, 48
historical files, 20 forks) and partial/rate-limited results are labelled.
Deep score = basic score −20 per history-only critical (cap −40) −5 per
finding copied into forks (cap −15). A local **watchlist** re-checks saved
repos on click with change alerts — there is **no background/email
monitoring yet** on the static site; the server design (GitHub App webhooks,
installation tokens, private key in a secret manager, Student Pack hosting,
redacted-only storage) is in
[docs/monitoring-backend.md](docs/monitoring-backend.md). The **agency
portfolio** groups scanned/watched repos by client label, worst-first, with
white-label HTML and redacted CSV exports (small AgentLeak credit line;
Lifetime removal later). Deep-scan metering counts finished runs,
display-only like the rest until accounts/entitlement launch.
Slice 7 adds the **GitHub Action** (composite, repo root `action.yml`:
scan on push/PR, redacted job summary, `score`/`verdict`/count outputs,
optional fail-on-critical; usage + badge in
[docs/action-usage.md](docs/action-usage.md)), a polished **CLI**
(`--help/--json/--sarif/--fix-prompt/--fail-on`, exit codes 0/1/2), a
**benchmark harness** (`npm run benchmark`; synthetic corpus, runs
Gitleaks/TruffleHog only if installed — latest run: AgentLeak 8/8
leaking, 0/4 false alarms, competitors not installed so no numbers
claimed, [docs/benchmark.md](docs/benchmark.md)), SEO checker pages
(Claude Code settings / Cursor mcp.json / MCP config) with OG meta +
sitemap/robots, and launch assets ([docs/launch.md](docs/launch.md),
[docs/chrome-web-store.md](docs/chrome-web-store.md)).

**Pending activations (need Yuvii / external accounts):** install GitHub
App `AgentLeakScan` on repos + live device-flow test (CORS fallback if
needed); claim Student Pack domain + point it at Pages; choose merchant
of record and open checkout; submit extension to Chrome Web Store;
install Gitleaks/TruffleHog and publish real benchmark numbers; server
monitoring backend (designed, not live). Nothing above is faked in the
product — unconfigured features say "coming soon" plainly.

Implemented:

- Target agent files: Claude Code, Cursor, Codex, Gemini, Copilot, Windsurf,
  VS Code MCP configs, instruction files, `.env` tracking.
- Provider patterns: Stripe live, AWS, GitHub/GitLab/npm tokens, Anthropic,
  OpenAI, Google, Slack, private keys, JWTs (Supabase service-role vs anon).
- **Shell-command analysis:** `mysql -p…`, `PGPASSWORD=…`, database
  connection strings with embedded passwords, `--api-key` flags, bearer
  tokens, `curl -u user:pass`, `sshpass`.
- MCP env blocks and args, keyword-context assignments with placeholder
  filtering.
- Authority rules: allow-all Bash, permission bypass, `curl | sh` hooks,
  unpinned MCP servers, local-only files tracked in git, missing
  `.gitignore` protection.
- Redacted findings only, transparent 0–100 risk score, simple-English
  summary (what happened / how bad / do this now).
- Fix-prompt generator per agent (Claude Code, Cursor, Codex, Gemini CLI,
  Copilot) with no secret values inside.
- Closure workflow: ordered provider checklists (Supabase, Stripe, AWS,
  GitHub, GitLab, npm, OpenAI, Anthropic, Google, Slack, database,
  private-key and generic), persisted locally by redacted finding identity.
- Re-check diff (closed / still open / newly found), proof receipt when
  criticals close, saved reports + trend, display-only metering, and a
  permission-gated testimonial draft after a clean re-check.
- Deep scan: git-history exposure timeline, fork-copy detection, branch
  option, capped + partial-labelled, token optional for private repos.
- Watchlist with one-click re-check + change alerts (local only; weekly
  server monitoring designed in docs/monitoring-backend.md, not live).
- Agency portfolio: client labels, worst-first summary, white-label HTML
  report and redacted CSV export.

## Try it

Requires Node.js ≥ 22.6 (native TypeScript support). Scanner/CLI have no
runtime dependencies; the website build uses esbuild (dev only).

```bash
npm install                       # dev tooling (esbuild) for the website
npm test                          # corpus + web logic tests
npm run preview                   # build website, serve http://localhost:4173
npm run build:extension           # build dist-extension/ + agentleak-extension.zip
npm run benchmark                 # synthetic-corpus benchmark (docs/benchmark.md)
```

### CLI

Not published to npm yet — run it from a clone (or use the GitHub Action):

```bash
node src/cli.ts /path/to/repo                    # human-readable report
node src/cli.ts /path/to/repo --json             # redacted JSON report
node src/cli.ts /path/to/repo --sarif            # SARIF 2.1.0 for code scanning
node src/cli.ts /path/to/repo --fix-prompt --agent=claude-code
node src/cli.ts --help                           # all options
```

Exit codes: `0` pass · `1` findings at/above `--fail-on` (default:
critical) · `2` usage/scan error. Secret values are never printed.

### GitHub Action

```yaml
- uses: actions/checkout@v4
- uses: jarvuuy-max/agentleak@main
  with:
    fail-on-critical: "true"
```

Full workflow, outputs and clean-badge markdown:
[docs/action-usage.md](docs/action-usage.md).

### Deploy the website (GitHub Pages)

`.github/workflows/pages.yml` builds and deploys `dist/` on every push to
`main`. One-time setup: repo **Settings → Pages → Source: GitHub Actions**.
Custom domain (GitHub Student Developer Pack): add the domain in
Settings → Pages, then point DNS at GitHub Pages per GitHub's docs.
Hosting plan stays Student Pack + GitHub Pages, **not Vercel**.

As a library:

```ts
import { scanFiles, generateFixPrompt } from "@agentleak/scanner";

const report = scanFiles(
  [{ path: ".claude/settings.local.json", content: "..." }],
  { repoName: "my-repo" },
);
console.log(report.score, report.verdict, report.summary);
console.log(generateFixPrompt(report, "claude-code"));
```

### Install the extension (unpacked, until Chrome Web Store listing)

```bash
npm install
npm run build:extension
```

Then in Chrome/Brave/Edge: open `chrome://extensions`
(`brave://extensions` / `edge://extensions`), enable **Developer mode**,
click **Load unpacked**, and select the `dist-extension/` folder. Pin
AgentLeak, open any public GitHub repo, and click **◉ Check leaks**
(or the toolbar icon — the panel auto-detects the repo from your GitHub
tab and follows SPA navigation; leaving repo pages clears it). Panel
matches the website theme (light/dark toggle, follows OS by default). The side panel also scans a
local project folder before you commit (folder only, no zip yet).

Extension permissions are narrow by design: `github.com` only, plus
`api.github.com` and `raw.githubusercontent.com` to fetch public agent
files; `sidePanel` + `storage` (remembers detected repo + theme). No
all-sites access, no use of your GitHub login session — so private repos
do not scan in the extension; use Check my Git on the website.

## Privacy rules (non-negotiable)

- Secret values are **never stored, logged, or printed** — findings carry
  only a redacted prefix and length.
- The scanner makes **zero network calls** and never verifies a secret by
  using it against a live service.
- Read-only always: AgentLeak never writes to your repo. The fix prompt is
  for *your* agent, under your control.
- Rotating a leaked secret in the provider dashboard is always your manual
  step — deleting the file alone does not fix a leak.

## Roadmap

1. **Slice 0 — scanner core + corpus** ✅
2. **Slice 1 — public repo URL scan on the web + analysed report + share loop** ✅ (this repo)
3. **Slice 2 — Chrome extension: "Check leaks" button + side panel** ✅
4. **Slice 3 — "Check my Git": GitHub App device flow, all-repo reports** ✅ app `AgentLeakScan` created + Client ID configured; install + live device-flow test pending (docs/github-app-setup.md)
5. **Slice 4 — rotation closure checklist + re-check + proof receipt** ✅ local-first (no account backend yet)
6. **Slice 5 — Lifetime + payments** 🔶 groundwork done (pricing, waitlist,
   license stub, legal pages, provider comparison); checkout opens after
   Yuvii picks a merchant of record and creates the product
   (docs/payments-setup.md). Core free forever, criticals never paywalled,
   one-time unlock, no subscription.
7. **Slice 6 — Deep scan + monitoring groundwork + agency portfolio** ✅
   client-side (history/forks/timeline, watchlist alerts, client labels,
   white-label/CSV exports); weekly server monitoring designed, not live
   (docs/monitoring-backend.md)
8. **Slice 7 — GitHub Action + CLI + launch assets** ✅ composite Action
   (`action.yml`), CLI polish (JSON/SARIF/fix-prompt), benchmark harness
   (competitor run pending tool install), SEO checker pages, launch +
   Chrome Web Store drafts. Marketplace listing, store submission,
   domain claim and checkout remain activation steps (see Status).

**Hosting plan:** domain and hosting through the GitHub Student Developer
Pack (free 1-year domain, student cloud credit), portable Docker/standalone
build, **not Vercel**. Architecture stays portable so we can migrate before
student credit expires; domain renewal is planned, not a surprise.

## Contributing

Issues and PRs welcome, especially:

- New agent config file formats and where they hide secrets.
- False positives/negatives — please use synthetic examples only, **never
  paste a real secret** in an issue.
- Detection rules with a corpus test case (fake secrets built by string
  concatenation, like the existing tests).

## License

MIT
