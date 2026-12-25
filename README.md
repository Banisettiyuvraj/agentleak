<div align="center">

<img src="web/favicon.svg" width="72" height="72" alt="AgentLeak logo">

# AgentLeak

**Check your Git for secrets your AI coding agent leaked.**

[![Live site](https://img.shields.io/badge/live-banisettiyuvraj.github.io%2Fagentleak-FF5A3C)](https://banisettiyuvraj.github.io/agentleak/)
[![Tests](https://img.shields.io/badge/tests-51%20passing-0C7C74)](#development)
[![License: MIT](https://img.shields.io/badge/license-MIT-14181D)](LICENSE)
[![Version](https://img.shields.io/badge/version-0.8.0-FF5A3C)](CHANGELOG.md)

[Live demo](https://banisettiyuvraj.github.io/agentleak/) ·
[Check my Git](https://banisettiyuvraj.github.io/agentleak/#check-my-git) ·
[Extension](#chrome-extension) ·
[Pricing](https://banisettiyuvraj.github.io/agentleak/#pricing) ·
[Changelog](CHANGELOG.md)

</div>

Claude Code, Cursor, Codex and friends save approved commands and config into
repo files like `.claude/settings.local.json`, `.mcp.json` and `CLAUDE.md`.
If a command held a password or API key, the secret went with it — and got
committed to GitHub. General secret scanners miss many of these, especially
human passwords inside shell commands.

AgentLeak is built for exactly that surface:

> **Discover → Close → Prove**
> Find the leak, get a simple-English analysed report per repo, hand a ready
> fix prompt to your AI CLI, re-check, and keep proof of closure.

![AgentLeak report — clean result (sample data)](store/screenshot-1-clean-report.png)
![AgentLeak report — critical findings (sample data)](store/screenshot-3-fix-prompt-dark.png)

<sub>Screenshots use labelled sample data. No real secrets, users or metrics are shown.</sub>

## Features by surface

| Surface | What it does | Status |
|---|---|---|
| 🌐 **Website — public scan** | Paste a public repo URL; agent files are fetched from GitHub and scanned **in your browser**. Simple-English report, risk score, fix prompt, share block. | ✅ Live |
| 🐙 **Check my Git** | Read-only GitHub App (`AgentLeakScan`) device-flow sign-in; scan selected repos including private; ranked account summary. | ✅ Built — live sign-in test pending |
| 🧩 **Chrome extension** | “Check leaks” button on GitHub repo pages, side-panel report, local-folder scan before you commit, narrow permissions. | ✅ v0.4.0 — Web Store pack ready, not yet submitted |
| 🕳️ **Deep scan** | Git-history exposure timeline, removed-but-in-history badges, fork-copy checks. | ✅ Live (sampled, caps stated) |
| ✅ **Closure + proof** | Provider rotation checklists, before/after re-check, downloadable proof receipt (SHA-256 hash), saved-report library. | ✅ Live (local-first) |
| 👥 **Agency portfolio** | Client labels, worst-first portfolio, white-label HTML + redacted CSV export, watchlist re-checks. | ✅ Live (local-first) |
| ⚙️ **GitHub Action + CLI** | Scan on push/PR with redacted job summary; CLI with JSON/SARIF/fix-prompt output. | ✅ In repo |

## How it works

1. **Discover** — AgentLeak reads only AI-agent files (`.claude/`, `.cursor/`,
   `.codex/`, `.mcp.json`, `CLAUDE.md`, `AGENTS.md`, MCP configs, hooks and
   permission rules) and looks for provider keys, connection strings, env
   secrets and passwords hidden inside approved shell commands.
2. **Understand** — every repo gets a simple-English report first
   (*what happened / how bad / do this now*), then technical detail:
   redacted findings, what each secret unlocks, exposure and fork copies.
3. **Close** — copy one ready prompt into Claude Code, Cursor, Codex or
   Gemini CLI. It rotates first (in the provider dashboard), removes the
   secret, moves values to `.env`, tightens permissions and verifies.
4. **Prove** — re-check compares before/after and produces a proof receipt
   you can show a client or teammate.

## Quick start

### Website (no install)

Open [banisettiyuvraj.github.io/agentleak](https://banisettiyuvraj.github.io/agentleak/),
paste a public repo like `owner/repo`, press **Check leaks**.

### Chrome extension

```bash
git clone https://github.com/Banisettiyuvraj/agentleak.git
cd agentleak && npm install && npm run build:extension
```

Then `chrome://extensions` → Developer mode → **Load unpacked** →
select `dist-extension/` → pin it → open any public GitHub repo →
**◉ Check leaks**. Works in Chrome, Brave and Edge.

### CLI

```bash
npm install
node src/cli.ts .                 # scan current folder
node src/cli.ts . --json          # machine-readable
node src/cli.ts . --fix-prompt --agent=claude
```

Exit codes: `0` pass, `1` findings, `2` usage/scan error.
Not published to npm yet — run from a clone or use the Action.

### GitHub Action

```yaml
- uses: actions/checkout@v4
- uses: Banisettiyuvraj/agentleak@main
  with:
    fail-on-critical: "true"
```

Full inputs/outputs and badge: [docs/action-usage.md](docs/action-usage.md).

## Architecture

One TypeScript scanner engine shared by every surface. The website and
extension run it locally; there is no AgentLeak backend holding your code.

```mermaid
flowchart LR
  A[GitHub repo / local folder] --> B[Target agent files only]
  B --> C[Scanner engine<br/>src/scanner.ts]
  C --> D[Analysed report<br/>simple English + score]
  D --> E[Fix prompt<br/>for your AI CLI]
  D --> F[Closure checklist<br/>+ re-check]
  F --> G[Proof receipt]
  C -.-> H[Website]
  C -.-> I[Chrome extension]
  C -.-> J[CLI / GitHub Action]
  C -.-> K[Check my Git<br/>GitHub App, read-only]
```

## Privacy & security

- Public scans run **in your browser**; files go from GitHub to your device.
- Secret values are **never stored, logged, emailed or shown** — findings are
  redacted (short prefix + length). Saved data is redacted metadata in your
  own browser's local storage.
- GitHub App access is **read-only, selected repos only**, token kept in your
  tab; revoke anytime. Extension permissions: `github.com` + GitHub API only.
- AgentLeak never writes to your repo and never tests, uses, publishes or
  sells found secrets.
- Honest limits: basic scan covers current agent files; deep scan samples
  history/forks with stated caps. “Clean” means no leaks found in scope —
  no scanner can guarantee a repo is safe.

See [Privacy](https://banisettiyuvraj.github.io/agentleak/privacy.html),
[Terms](https://banisettiyuvraj.github.io/agentleak/terms.html) and
[SECURITY.md](SECURITY.md).

## Pricing

One-time, no subscription — **critical findings are never paywalled**.

| | Free for good | 5 free uses each | Lifetime |
|---|---|---|---|
| Public scan, extension check, folder scan, Check my Git basic, critical findings, fix prompt, Action/CLI, badge | ✅ | | ✅ unlimited |
| Deep history/fork scan, full report, closure + receipt, agency portfolio, monitoring, saved library | | ✅ | ✅ unlimited |
| Price | $0 | $0 | **$29 one-time** ($19 launch, India ₹999 later) |

Checkout is not open yet (merchant-of-record setup pending) — the site says
so plainly and offers a waitlist instead of a fake checkout.

## Status & roadmap

| Slice | Scope | Status |
|---|---|---|
| 0 | Scanner engine + synthetic corpus + fix prompt | ✅ Done |
| 1 | Public-scan website (GitHub Pages) | ✅ Live |
| 2 | Chrome extension | ✅ v0.4.0 (store submission pending) |
| 3 | Check my Git (GitHub App) | ✅ Built (live sign-in test pending) |
| 4 | Closure checklists + proof receipt | ✅ Done (local-first) |
| 5 | Pricing + legal pages | ✅ Groundwork (checkout pending) |
| 6 | Deep scan + watchlist + agency | ✅ Done (backend monitoring pending) |
| 7 | GitHub Action + CLI + launch/SEO | ✅ Done |
| — | Custom domain, checkout, Chrome Web Store, server monitoring/entitlement, competitor benchmark | ⏳ Pending activation |

Benchmark: on the synthetic corpus AgentLeak finds 8/8 planted leaks
(4/4 command-embedded passwords) with 0 false alarms; the
Gitleaks/TruffleHog comparison harness is in
[docs/benchmark.md](docs/benchmark.md) and will be published only from a
real run.

## Development

```bash
npm install
npm test              # 51 tests
npm run build:web     # static site -> dist/
npm run build:extension
npm run preview       # http://localhost:4173
npm run benchmark
```

Node ≥ 22.6, TypeScript, esbuild. No backend, no paid infrastructure;
hosted on GitHub Pages (custom domain pending).

## Contributing

Issues and PRs welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).
**Never paste a real secret** in an issue, PR or screenshot; use redacted
or synthetic examples only.

## Licence

[MIT](LICENSE) © Yuvraj (Banisettiyuvraj)
