# Migration: jarvuuy-max → Banisettiyuvraj (main account)

All repo/site references now point to `Banisettiyuvraj/agentleak` and
`https://banisettiyuvraj.github.io/agentleak/`.
The GitHub App **AgentLeakScan** stays owned by the old `jarvuuy-max`
account (name/slug/Client ID unchanged) — it is installable by any
account, so Check my Git works on the new account after installing it
there. Only mentions of `jarvuuy-max` left in the repo are this history
note and the app-owner note in `docs/github-app-setup.md`.

## 1. Push from your existing clone (commit 15bd801)

You already have `~/agentleak` cloned with the production commit, and
your laptop Git is logged in as Banisettiyuvraj. Unzip the new pack
over it first so URLs are updated:

```bash
cd ~/agentleak
unzip -o ~/Downloads/agentleak-main-account.zip -d /tmp/agentleak-main
cp -a /tmp/agentleak-main/agentleak/. .
npm install && npm test && npm run build:web && npm run build:extension
git add -A
git commit -m "Move to main account Banisettiyuvraj: update repo/site URLs"
```

Create the new repo and push (pick one):

```bash
# Option A: gh CLI creates + pushes
gh repo create Banisettiyuvraj/agentleak --public --source=. --remote=main-account --push

# Option B: create empty public repo "agentleak" at github.com/new first, then:
git remote add main-account https://github.com/Banisettiyuvraj/agentleak.git
git push -u main-account main
```

## 2. Enable GitHub Pages

Repo → Settings → Pages → Source: **GitHub Actions**.
Wait for the "Deploy website to GitHub Pages" workflow (Actions tab),
then verify: https://banisettiyuvraj.github.io/agentleak/
Also check a bogus URL shows the branded 404 and the scan works.

## 3. Repo settings

```bash
gh repo edit Banisettiyuvraj/agentleak \
  --description "Check your Git for secrets your AI coding agent leaked — analysed report per repo, fix prompt for your AI CLI, proof of closure." \
  --homepage "https://banisettiyuvraj.github.io/agentleak/" \
  --add-topic ai-agents --add-topic secret-scanning --add-topic claude-code \
  --add-topic cursor --add-topic mcp --add-topic developer-tools \
  --add-topic chrome-extension --add-topic security --add-topic typescript
```

Then: pin the repo on your profile (Customize your pins), and enable
private vulnerability reporting (Settings → Security → Private
vulnerability reporting).

## 4. Install AgentLeakScan on the new account

Open https://github.com/apps/agentleakscan/installations/new while
logged in as Banisettiyuvraj → select repositories (include a private
one) → Install. Then test Check my Git at
https://banisettiyuvraj.github.io/agentleak/#check-my-git

## 5. Old repo + LinkedIn

- After the new site verifies, archive `jarvuuy-max/agentleak`
  (Settings → Archive) or add a README note pointing to the new repo.
  Keep it until the new Pages site + Check my Git are confirmed.
- LinkedIn: update Featured/Projects/post links to
  https://banisettiyuvraj.github.io/agentleak/ and
  https://github.com/Banisettiyuvraj/agentleak (drafts in
  `docs/showcase-plan.md`).
- Google Search Console: add the new URL-prefix property and submit
  the sitemap again (see `docs/seo-setup.md`).
