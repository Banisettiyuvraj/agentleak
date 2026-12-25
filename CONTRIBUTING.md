# Contributing to AgentLeak

Thanks for helping make AI-agent leaks easier to find and close.

## Ground rules

- **Never paste a real secret** — in issues, PRs, tests or screenshots.
  Use synthetic values built by string concatenation, like the existing
  corpus in `test/corpus.test.ts`.
- Findings must stay redacted: no secret values in reports, logs, fix
  prompts, receipts or exports. There are tests for this; keep them green.
- Critical findings are never paywalled. Privacy promises in the README
  are product requirements, not marketing copy.

## Setup

```bash
git clone https://github.com/Banisettiyuvraj/agentleak.git
cd agentleak
npm install
npm test
npm run preview        # website at http://localhost:4173
npm run build:extension
```

Node ≥ 22.6 required.

## Good first contributions

- New detection rules with synthetic corpus cases (leaking + clean look-alike)
- Agent-file targets for new coding tools
- False-positive fixes with a regression test
- Docs, checker-page content, translations of the simple-English summary

## Pull requests

1. Fork, branch, make the change with tests.
2. `npm test && npm run build:web && npm run build:extension` must pass.
3. Describe what changed, why, and how you verified it. Screenshots for UI
   changes (sample data only).

## Reporting bugs

Use the bug template. Include repo shape (file names, redacted finding
types) — never the secret itself. Security issues: see SECURITY.md.
