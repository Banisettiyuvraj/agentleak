# AgentLeak benchmark

Honest rules: same corpus for every tool, synthetic cases labelled as
synthetic, no competitor numbers unless the tool actually ran here.

## Run it

```bash
node scripts/benchmark.mjs          # markdown table
node scripts/benchmark.mjs --json   # machine-readable, per-case rows
```

The harness builds a synthetic corpus (8 leaking + 4 clean agent-file
cases, fake secrets assembled by concatenation), scans it with AgentLeak,
and — **only if the binaries are installed** — runs Gitleaks
(`gitleaks detect --no-git`) and TruffleHog (`trufflehog filesystem`) on
the same files. Missing binaries are reported as "not installed — not
run"; nothing is estimated or copied from marketing pages.

## Latest run

Environment: this repo's dev container, 25 Dec 2026. Gitleaks and
TruffleHog were **not installed**, so no competitor numbers exist yet.

| Tool | All leaking cases | Command-embedded passwords |
| --- | --- | --- |
| AgentLeak | 8/8 found · 0/4 false alarms | 4/4 found |
| Gitleaks | not installed — not run | not installed — not run |
| TruffleHog | not installed — not run | not installed — not run |

The full test corpus (`npm test`, `test/corpus.test.ts`) is larger:
26 leaking + 8 clean/look-alike cases. The benchmark corpus is the subset
that also makes sense as files on disk for external tools.

## What this does and does not prove

- It proves the engine catches the leak shapes it was built for,
  including human passwords inside approved shell commands
  (`mysql -p…`, `PGPASSWORD=…`, DSNs, `curl -u user:pass`) — the class
  format-based scanners are known to miss (Apiiro, Nov 2026: 215 of 1,122
  leaking `.claude/settings.local.json` files were flagged by neither
  Gitleaks nor TruffleHog).
- It does **not** prove real-world recall. The corpus is self-authored;
  treat 8/8 as a floor check. The next step is installing Gitleaks and
  TruffleHog and publishing the same table with their real numbers,
  whatever they are.
- Finding a benchmark false positive is a feature: the first run flagged
  `PGPASSWORD=$DB_PASSWORD` (an env reference, not a leak). The scanner
  now treats `$VAR`/`$(…)`/`%VAR%` references as placeholders, and the
  case stays in the corpus as a regression guard.
