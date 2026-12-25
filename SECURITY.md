# Security policy

AgentLeak is a security tool, so reports about AgentLeak itself matter.

## Reporting a vulnerability

Please report privately via GitHub: repo → **Security** → **Report a
vulnerability** (private vulnerability reporting), or open an issue titled
“Security contact request” **without details** and wait for a private channel.

**Never paste a real secret** in a report — yours or anyone else's.
Redacted prefixes, file names and synthetic examples are enough.

## Scope

In scope: scanner false negatives/positives with security impact, secret
values appearing anywhere they shouldn't (report, fix prompt, receipt,
logs, exports), extension permission issues, GitHub App token handling,
XSS in report rendering.

Out of scope: leaks in third-party repos (notify that repo's owner —
rotate first), rate limits from GitHub's API, “clean” results outside the
stated scan scope.

## Our promises

- Secret values are never stored, logged, emailed, tested or sold.
- Read-only GitHub access, selected repos only, narrow extension permissions.
- We will acknowledge reports, fix confirmed issues, and credit reporters
  who want credit.
