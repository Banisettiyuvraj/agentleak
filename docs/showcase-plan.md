# AgentLeak showcase plan — GitHub + LinkedIn

For Yuvii (Banisettiyuvraj), Fedora. Honest positioning: a complete working
product built by a student; pending activations (custom domain, checkout,
Chrome Web Store, backend monitoring) are stated, not hidden. No fake
metrics, users or testimonials anywhere.

## 1. Push to GitHub (existing repo, recommended)

The repo `Banisettiyuvraj/agentleak` already exists and the site deploys from
it, so update it in place — history, Pages and the GitHub App stay intact.

```bash
# 1. Unzip the production pack somewhere clean
mkdir -p ~/agentleak-pack && cd ~/agentleak-pack
unzip ~/Downloads/agentleak-production.zip   # adjust path to where you saved it

# 2. Clone your repo
cd ~
git clone https://github.com/Banisettiyuvraj/agentleak.git
cd agentleak

# 3. Copy pack contents over the clone (includes .github workflows)
cp -a ~/agentleak-pack/agentleak/. .

# 4. Verify before committing
npm install
npm test
npm run build:web
npm run build:extension
git status --short

# 5. Commit + push
git add -A
git commit -m "Production showcase: README, repo hygiene, CI, changelog"
git push origin main
```

Expected: tests pass (51), site redeploys via the Pages workflow in a
couple of minutes, new Test workflow runs on the push.

### Alternative: brand-new repo

```bash
cd ~/agentleak-pack/agentleak
git init -b main
git add -A
git commit -m "AgentLeak v0.8.0"
gh repo create Banisettiyuvraj/agentleak --public --source=. --push
# then: Settings > Pages > Source: GitHub Actions
```

Only use this if you deliberately want a fresh history; you would need to
re-enable Pages and re-check the GitHub App homepage URL.

## 2. Repo settings (gh CLI)

```bash
gh repo edit Banisettiyuvraj/agentleak \
  --description "Check your Git for secrets your AI coding agent leaked — analysed report per repo, fix prompt for your AI CLI, proof of closure." \
  --homepage "https://banisettiyuvraj.github.io/agentleak/" \
  --add-topic ai-agents --add-topic secret-scanning --add-topic claude-code \
  --add-topic cursor --add-topic mcp --add-topic developer-tools \
  --add-topic chrome-extension --add-topic security --add-topic typescript
```

Then in the GitHub UI: profile → **Customize your pins** → pin `agentleak`
first. Enable private vulnerability reporting: repo Settings → Security.

## 3. Release v1.0.0

Wait until Check-my-Git live sign-in is verified, then:

```bash
cd ~/agentleak
git tag -a v1.0.0 -m "AgentLeak v1.0.0 — website, extension, Check my Git, closure proof, Action/CLI"
git push origin v1.0.0
gh release create v1.0.0 --title "AgentLeak v1.0.0" \
  --notes "Discover → Close → Prove for AI-agent secret leaks. Live: https://banisettiyuvraj.github.io/agentleak/ — see CHANGELOG.md. Pending: custom domain, checkout, Chrome Web Store listing."
```

Attach `agentleak-extension.zip` (from `npm run build:extension`) to the
release so people can install without building.

## 4. Profile README snippet

In `Banisettiyuvraj/Banisettiyuvraj` README:

```markdown
### 🔍 AgentLeak — check your Git for secrets your AI agent leaked
Claude Code/Cursor save approved commands into repo files; passwords inside
them get committed. AgentLeak scans agent files in your browser, explains
findings in simple English, gives your AI a fix prompt, and proves closure.
**Live:** https://banisettiyuvraj.github.io/agentleak/ · **Code:** https://github.com/Banisettiyuvraj/agentleak
```

## 5. LinkedIn

**Banner:** use `store/marquee-1400x560.png` (coral/teal, logo + tagline)
or a screenshot of the live hero in dark mode. Keep your photo; banner
carries the product.

**Featured section entry:**
- Title: `AgentLeak — Check your Git for secrets your AI coding agent leaked`
- Link: https://banisettiyuvraj.github.io/agentleak/
- Description: `Live product: browser-local scanner for Claude Code/Cursor/MCP config leaks, Chrome extension, GitHub App, closure proof receipts. Built end-to-end as a student; critical findings always free.`

**Projects entry:**
- Name: `AgentLeak`
- Description: `Discover → Close → Prove for AI-agent secret leaks. One TypeScript scanner engine across website, Chrome extension, CLI and GitHub Action; read-only GitHub App for private repos; simple-English reports + fix prompts for AI CLIs; proof-of-closure receipts. 51 tests, MIT, live on GitHub Pages. Pending: custom domain, checkout, Web Store listing.`
- Link: repo URL; skills: TypeScript, Chrome Extensions, GitHub Apps, Web Security, Product Development.

**Skills to add:** TypeScript, JavaScript, Chrome Extension Development,
GitHub, Web Application Security, API Integration, Product Management,
UI Design.

### Launch post draft (honest, no invented numbers)

> Your AI coding agent may have leaked your keys. 🔍
>
> Claude Code and Cursor save approved shell commands into repo files like
> `.claude/settings.local.json`. If a command contained a password, that
> password is now in your git history. Research found 100k+ such files
> public on GitHub — and general secret scanners missed many, because
> human passwords inside commands don't look like API keys.
>
> So I built **AgentLeak** — as a B.Tech student, end to end:
>
> ✅ Paste a repo → analysed report in simple English (scan runs in your browser)
> ✅ Chrome extension with a “Check leaks” button on GitHub pages
> ✅ Check my Git: read-only GitHub App for private repos
> ✅ A ready fix prompt to hand back to your AI CLI
> ✅ Re-check + proof-of-closure receipt
> ✅ Deep history/fork scan, agency portfolio, GitHub Action + CLI
>
> Critical findings are never paywalled — knowing you leaked a live key is
> safety information.
>
> Still pending, stated plainly: custom domain, checkout, Chrome Web
> Store listing. Everything else is live and open source (MIT).
>
> Try it on your own repo 👇
> https://banisettiyuvraj.github.io/agentleak/
> Code: https://github.com/Banisettiyuvraj/agentleak
>
> Feedback welcome — especially false positives/negatives on real repos.
> #BuildInPublic #DevTools #CyberSecurity #AI #OpenSource

Post Tue–Thu morning IST, reply to every comment, pin the post, and add
the Featured entry the same day. Do not claim users, revenue or ratings
until they are real.
