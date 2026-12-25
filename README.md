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

## Status: Slice 0 (scanner core)

This repo currently contains the scanner engine only — no website or
extension yet. It is the shared core that the web app, Chrome extension,
GitHub App, Action, and CLI will all use.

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

## Try it

Requires Node.js ≥ 22.6 (native TypeScript support). No dependencies.

```bash
npm test                          # synthetic corpus: recall + false positives
node src/cli.ts /path/to/repo     # scan a folder, redacted JSON report
node src/cli.ts /path/to/repo --fix-prompt --agent=claude-code
```

Exit code is `1` when critical findings exist (CI-friendly), `0` otherwise.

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

1. **Slice 0 — scanner core + corpus** (this repo, in progress)
2. Public repo URL scan on the web + analysed report + share loop
3. Chrome extension: "Check leaks" button on GitHub repo pages
4. "Check my Git": GitHub App (read-only, selected repos), all-repo reports
5. Rotation closure checklist + re-check + signed proof receipt
6. Lifetime access (Sitepeel-style: core free forever, criticals never
   paywalled, limited heavy features, one-time unlock — no subscription)
7. Deep history/fork scan, weekly monitoring, agency portfolio
8. GitHub Action + CLI release, benchmark vs Gitleaks/TruffleHog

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
