# AgentLeak GitHub Action

Scan your repo's AI coding-agent files (`.claude/`, `.cursor/`, `.mcp.json`,
`CLAUDE.md`, `AGENTS.md`, …) on every push and pull request. Findings are
redacted — secret values are never printed in logs or summaries.

## Copy-paste workflow

Create `.github/workflows/agentleak.yml` in your repo:

```yaml
name: AgentLeak
on: [push, pull_request]
permissions:
  contents: read
jobs:
  agentleak:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: Banisettiyuvraj/agentleak@main
        with:
          fail-on-critical: "true"   # set "false" to warn only
          # path: "."                # folder to scan, if not repo root
```

> Pin to a release tag or commit SHA instead of `@main` once you rely on it
> in CI. AgentLeak is pre-1.0; inputs/outputs may still change.

## Inputs

| Input | Default | Meaning |
| --- | --- | --- |
| `path` | `.` | Folder to scan, relative to the workspace |
| `fail-on-critical` | `"true"` | Fail the job when critical findings exist |
| `node-version` | `"22"` | Node.js version (scanner needs ≥ 22.6) |

## Outputs

`score` (0–100), `verdict` (Critical/Warning/Clean), `critical-count`,
`warning-count`, `files-scanned`. Example:

```yaml
      - uses: Banisettiyuvraj/agentleak@main
        id: leak
        with:
          fail-on-critical: "false"
      - run: echo "Score ${{ steps.leak.outputs.score }} — ${{ steps.leak.outputs.verdict }}"
```

Every run also writes a redacted markdown report to the job summary.

## Clean badge

After a clean scan, add this to your README (links to the free checker):

```markdown
[![Checked with AgentLeak](https://img.shields.io/badge/AgentLeak-checked_clean-brightgreen)](https://banisettiyuvraj.github.io/agentleak/)
```

Only add it if your latest scan is actually clean — the badge is a claim,
not decoration. Re-check after big agent sessions.

## Scope and limits

- Agent files in the checked-out workspace only: no git history, no forks
  (the website's deep scan covers those).
- A clean result is not a guarantee the repo is safe.
- If a critical finding appears: **rotate the secret in the provider
  dashboard first**, then remove it from the repo. Deleting the file alone
  does not close a leak, and the old value stays in git history.
- SARIF output is available from the CLI (`--sarif`) if you want results in
  GitHub code scanning; uploading SARIF needs `security-events: write`.
