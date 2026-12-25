# AgentLeak launch drafts

Rules for every draft: no invented users, testimonials, stars, or scan
counts. Numbers allowed: Apiiro's published research (cited), our
synthetic benchmark (labelled synthetic), prices from the pricing page.
Update links if the Student Pack custom domain replaces GitHub Pages.

Site: https://banisettiyuvraj.github.io/agentleak/
Repo: https://github.com/Banisettiyuvraj/agentleak

---

## Product Hunt

**Name:** AgentLeak
**Tagline:** Check your Git for secrets your AI coding agent leaked
**Topics:** Developer Tools, Security, Artificial Intelligence, Open Source

**Description:**
Your AI coding agent saves approved commands into repo files. If a command
held a password, the secret went with it — and got committed. Apiiro found
1,122 public `.claude/settings.local.json` files containing real secrets;
215 were missed by both Gitleaks and TruffleHog, mostly human passwords
inside shell commands.

AgentLeak is built for exactly that surface: paste a public repo (or
"Check my Git" for all your repos, private included) and get a
simple-English analysed report per repo, a ready fix prompt for your AI
CLI, a rotation checklist, a re-check, and a proof receipt when the leak
is closed. Chrome extension adds a one-click check on every GitHub repo
page; GitHub Action + CLI guard CI. Scan runs in your browser, secret
values are never stored, critical findings are never paywalled. Free
core; one-time lifetime unlock for deep/closure/agency features — no
subscription.

**First comment (maker):** Hi, I'm Yuvii, a B.Tech student building this
in the open. The scanner core is MIT on GitHub. Honest limits up front:
basic scan covers current agent files; deep scan adds history/forks with
explicit caps; a clean result is not a guarantee. I'd love false
positive/negative reports (synthetic examples only — never paste a real
secret).

---

## Hacker News (Show HN)

**Title:** Show HN: AgentLeak – check your Git for secrets your AI agent leaked

**Body:**
When you approve a shell command in Claude Code ("don't ask again"), the
exact command is saved to `.claude/settings.local.json`. If it contained
a password, the secret is saved too, and the file often gets committed.
Apiiro (Nov 2026) found 104k public copies of that file, 1,122 with real
secrets, and 215 that neither Gitleaks nor TruffleHog flagged — mostly
human passwords inside commands, which match no key format.

AgentLeak scans the agent surface specifically: Claude/Cursor/Codex/
Gemini/Copilot configs, MCP env/args, instruction files, plus authority
risks (allow-all Bash, unpinned MCP servers, local files tracked in
git). Paste a public repo and the scan runs in your browser; findings
are redacted and secret values never leave the device. Each report
comes with a fix prompt for your AI CLI, a rotation checklist, re-check
diff, and a proof receipt. There's also a Chrome extension, a GitHub
Action, and a CLI; scanner core is MIT.

Benchmark honesty: on our synthetic corpus (8 leaking + 4 clean cases)
we catch 8/8 including 4/4 command-embedded passwords, 0 false alarms.
Gitleaks/TruffleHog weren't installed in the benchmark environment, so
we publish no competitor numbers yet — the harness is in the repo
(`scripts/benchmark.mjs`) and anyone can run the comparison.

Try it: https://banisettiyuvraj.github.io/agentleak/ · Code:
https://github.com/Banisettiyuvraj/agentleak

---

## X / Twitter thread

1. Your AI coding agent may have leaked your keys. When you approve a
command in Claude Code, it's saved to a repo file — password included.
Researchers found 1,122 public files like this holding real secrets. 🧵
2. General scanners missed 215 of them. Why? Human passwords inside
shell commands (`mysql -p…`) match no API-key format.
3. So I built AgentLeak: paste a repo → simple-English report → fix
prompt for your AI CLI → rotate → re-check → proof receipt. Scan runs
in your browser; secrets never stored.
4. Free core, criticals never paywalled, open-source scanner + GitHub
Action. Check your Git before someone else does:
https://banisettiyuvraj.github.io/agentleak/

---

## Reddit (r/developersIndia, Indie Hackers, FOSS communities)

**Title:** I built a free tool to check if your AI coding agent leaked
secrets into your GitHub repo

**Body:** Student dev here. Coding agents save approved commands/config
into repo files; secrets ride along and get committed (Apiiro found
1,122 public Claude settings files with real secrets). AgentLeak scans
agent files specifically, explains findings in simple English, gives a
fix prompt for your AI CLI, and tracks closure with a proof receipt.
Browser-local scan, MIT scanner core, GitHub Action + extension.
Feedback welcome — especially false positives (synthetic examples only,
never real secrets). Link: https://banisettiyuvraj.github.io/agentleak/

---

## Launch checklist (before posting anywhere)

- [ ] Custom domain claimed + HTTPS verified (or launch on Pages URL)
- [ ] Check my Git live test passed (install app, private repo scan)
- [ ] Extension submitted to Chrome Web Store (listing: docs/chrome-web-store.md)
- [ ] Gitleaks/TruffleHog benchmark actually run; docs/benchmark.md updated
- [ ] Own repos scanned clean; badge on README only if true
- [ ] Pricing/checkout live or waitlist wording confirmed honest
- [ ] Screenshots with synthetic data only
