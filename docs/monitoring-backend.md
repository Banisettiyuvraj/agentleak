# Weekly monitoring backend — design (not built yet)

Status: **design only.** The live site is static (GitHub Pages). It has a
local watchlist with one-click re-check and change alerts, but it cannot run
in the background, keep a schedule, or send email. This document is the plan
for turning monitoring into a real weekly service without breaking the
privacy rules. Nothing here is live until the backend exists and is tested
end-to-end; the UI must keep saying so until then.

## What "monitoring" must do

1. Every week (and on push events, see below), re-scan each monitored repo's
   agent files with the same scanner engine (`src/scanner.ts`).
2. Diff against the last stored result (redacted finding identities only).
3. Alert the owner only on change: new critical, critical closed, score drop.
   No weekly "all good" spam by default; optional monthly clean summary.
4. Never store secret values, repo contents, or file bodies — only redacted
   finding metadata (rule, type, file, structural path, redacted prefix +
   length), scores, timestamps, and exposure dates.

## Architecture

```
GitHub App (AgentLeakScan, already created)
  ├─ installation tokens (per-installation, short-lived, read-only Contents)
  ├─ webhooks (push / installation events) ──► backend /webhooks/github
  └─ private key ──► secret manager ONLY (never repo, never chat)
Backend (small Node service, portable Docker)
  ├─ scheduler (weekly sweep) + webhook-triggered scans (debounced)
  ├─ scanner engine (shared src/scanner.ts, zero network in engine)
  ├─ Postgres: accounts, installations, monitored repos, scan summaries,
  │            redacted findings, alert log, entitlement (Lifetime)
  └─ transactional email (alerts; redacted, fix link, no secret values)
Static site (GitHub Pages, unchanged) ──► backend API for account/monitoring UI
```

### GitHub App changes needed

- Enable **webhooks** on the app (currently off): events `push`,
  `installation`, `installation_repositories`. Webhook secret in the secret
  manager; verify `X-Hub-Signature-256` on every delivery.
- Generate the app **private key** only when the backend is ready. It is used
  to mint installation access tokens (JWT → installation token, ~1 hour,
  scoped to selected repos, Contents read-only). Store it in the hosting
  provider's secret manager / encrypted env — never in git, never in chat,
  never on the static site.
- User sign-in stays device flow (Slice 3) for the browser; the backend
  links a GitHub user to installations they administer. No client secret in
  the browser; if a web OAuth flow is added later, the secret lives only on
  the backend.

### Hosting (Student Pack, not Vercel)

- Static site stays on GitHub Pages with the Student Pack custom domain.
- Backend runs on Student Pack cloud credit (verify current offers at
  redemption: e.g. Azure for Students credit, Heroku credit, DigitalOcean
  credit — offers change). One small container + managed Postgres is enough;
  the scanner is CPU-light and stateless.
- Portability rule from the PRD: standard Docker image, env-var config,
  plain Postgres, no provider-only services. Write the migration note before
  credit expires; domain renewal reminder 60 days ahead.
- A tiny token-exchange worker (Slice 3 CORS fallback) can be the first
  backend deployable; monitoring builds on the same service.

### Scan + alert rules

- Weekly sweep: stagger by installation to respect GitHub rate limits
  (installation tokens get their own quota; still cap concurrency and back
  off on `403`/`429` with `Retry-After`).
- Push webhook: if a push touches agent-file paths, queue a scan for that
  repo (debounce 10 minutes per repo). This catches leaks within minutes,
  which is the real value; weekly sweep is the safety net.
- Deep scan on schedule: monthly history/fork refresh for monitored repos
  (caps from `web/deep.ts`), basic scan weekly/on-push.
- Alerts: email with repo, verdict, counts, redacted finding types, exposure
  age, and a link to the report/fix prompt. **Never** the secret value, file
  content, or a private repo name in a subject line sent to a shared inbox
  without opt-in. One alert per change, digest if multiple repos change.
- Closure: re-check clean → proof receipt stays available; alert log records
  found/closed timestamps for the agency SLA view.

### Data model (minimum)

- `accounts` (GitHub user id, email for alerts, created_at)
- `installations` (installation id, account id, suspended/removed state)
- `monitored_repos` (installation id, repo full name, client label, enabled)
- `scan_summaries` (repo, scanned_at, depth basic/deep, score, verdict,
  counts, oldest exposure days)
- `findings` (scan id, redacted identity hash, rule, type, file, structural
  path, redacted prefix, severity, first_seen, last_seen, status)
- `alerts` (account, repo, kind, sent_at, scan id)
- `entitlements` (account, lifetime purchase id, provider, verified_at)

No table has a column that can hold a secret value or file content. Add a
canary test: plant a fake secret, run the full pipeline, grep DB/logs/emails
for the value (PRD acceptance criteria).

### Entitlement + metering

- Monitoring is a 5-free-uses/lifetime feature (PRD §8): e.g. 5 monitored
  repo-weeks free, then Lifetime. Enforcement is server-side against the
  entitlement table; the browser display-only metering is replaced, not
  trusted. Critical findings are never paywalled: if monitoring lapses, the
  last report and fix prompt stay visible; only new scheduled scans stop.

### Failure + abuse handling

- Installation removed/suspended → stop scanning, mark repos inactive, email
  once. Token mint failure → retry with backoff, then pause that installation.
- Webhook replay/duplicates → idempotent by delivery id.
- Rate-limit budget per installation; a huge org cannot starve others.
- Account deletion: delete account, installations link, summaries, findings,
  alerts; confirm by email. Export: JSON of the same redacted data.

### Build order when backend starts

1. Token-exchange worker (unblocks Check my Git if CORS bites) + health check.
2. Webhook receiver + signature verification + installation registry.
3. Scheduler + basic scan + diff + email alert (one repo end-to-end first).
4. Account UI on the static site (monitor toggles, alert email, history).
5. Entitlement check + metering enforcement.
6. Deep-scan refresh + agency SLA fields (owner, age, client).
7. Canary/privacy test pass, then flip UI copy from "groundwork" to live.
