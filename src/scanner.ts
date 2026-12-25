// AgentLeak scanner core (Slice 0).
// Zero network calls, deterministic rules. Secret values are redacted at
// detection time and never appear in findings, reports, or fix prompts.

export type Severity = "critical" | "warning" | "info";
export type Confidence = "confirmed" | "likely" | "possible";
export type AgentKind =
  | "claude-code"
  | "cursor"
  | "codex"
  | "gemini-cli"
  | "copilot"
  | "generic";

export interface ScanFile {
  path: string;
  content: string;
  /** Whether the file is tracked in git. Defaults to true for repo scans. */
  tracked?: boolean;
}

export interface Finding {
  ruleId: string;
  severity: Severity;
  category: "secret" | "command-secret" | "authority" | "hygiene";
  type: string;
  title: string;
  file: string;
  structuralPath?: string;
  line?: number;
  /** Redacted evidence only, e.g. "sk_l...*** (32 chars)". Never the value. */
  redacted?: string;
  unlocks: string;
  confidence: Confidence;
  fixSteps: string[];
}

export interface ScanReport {
  engineVersion: string;
  rulesVersion: string;
  repoName?: string;
  scannedAt: string;
  filesScanned: number;
  score: number;
  verdict: "Critical" | "Warning" | "Clean";
  counts: { critical: number; warning: number; info: number };
  findings: Finding[];
  summary: { whatHappened: string; howBad: string; doThisNow: string };
}

export const ENGINE_VERSION = "0.1.0";
export const RULES_VERSION = "0.1.0";

// ---------------------------------------------------------------------------
// Target files (PRD 7.1)
// ---------------------------------------------------------------------------

const TARGET_EXACT = new Set([
  ".claude/settings.json",
  ".claude/settings.local.json",
  "claude.md",
  "claude.local.md",
  "agents.md",
  "gemini.md",
  ".mcp.json",
  ".cursor/mcp.json",
  ".cursorrules",
  ".vscode/mcp.json",
  ".windsurf/mcp.json",
  ".codex/config.toml",
  ".gemini/settings.json",
  "opencode.json",
  ".github/copilot-instructions.md",
  ".gitignore",
]);

export function isTargetFile(rawPath: string): boolean {
  const p = rawPath.replace(/\\/g, "/").replace(/^\.\//, "");
  const lower = p.toLowerCase();
  if (TARGET_EXACT.has(lower)) return true;
  if (lower.startsWith(".claude/") && lower.endsWith(".md")) return true;
  if (lower.startsWith(".cursor/rules/")) return true;
  const base = lower.split("/").pop() ?? "";
  if (base === ".env" || (base.startsWith(".env.") && !base.includes("example") && !base.includes("sample"))) return true;
  return false;
}

const LOCAL_ONLY = [".claude/settings.local.json", "claude.local.md"];
function isLocalOnly(path: string): boolean {
  const lower = path.toLowerCase();
  if (LOCAL_ONLY.some((f) => lower === f || lower.endsWith("/" + f))) return true;
  const base = lower.split("/").pop() ?? "";
  return base === ".env" || (base.startsWith(".env.") && !base.includes("example") && !base.includes("sample"));
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function redact(value: string): string {
  const prefix = value.slice(0, Math.min(4, value.length));
  return `${prefix}...*** (${value.length} chars)`;
}

const PLACEHOLDER =
  /(your[-_ ]|example|placeholder|changeme|change-me|xxxx|dummy|sample|test[-_]?key|insert[-_]|replace[-_]|<[^>]+>|\$\{[^}]+\}|\{\{[^}]+\}\}|process\.env|os\.environ|getenv|env\[|null|undefined|none|true|false|redacted|\*\*\*)/i;
// Shell/env references ($VAR, $(cmd), %VAR%) are not leaked values.
const ENV_REFERENCE = /^(\$[A-Za-z_({]|%[A-Za-z_][A-Za-z0-9_]*%)/;

function isPlaceholder(value: string): boolean {
  if (!value || value.length < 6) return true;
  if (ENV_REFERENCE.test(value)) return true;
  if (PLACEHOLDER.test(value)) return true;
  if (/^(.)\1+$/.test(value)) return true; // aaaaaaaa
  if (/^(abc|123|password|secret|token|letmein|admin)/i.test(value) && value.length < 12) return true;
  return false;
}

function shannonEntropy(s: string): number {
  const freq = new Map<string, number>();
  for (const ch of s) freq.set(ch, (freq.get(ch) ?? 0) + 1);
  let e = 0;
  for (const n of freq.values()) {
    const p = n / s.length;
    e -= p * Math.log2(p);
  }
  return e;
}

const ROTATE_FIRST =
  "Rotate first: change/revoke this secret in the provider dashboard so the old value stops working. Deleting the file alone does not fix a leak.";
const REMOVE_STEP =
  "Remove the secret from the repo, move the new value to a local .env (never committed), and add .env.example with a placeholder.";
const HISTORY_STEP =
  "If the repo is public, treat the old secret as copied forever (forks/clones keep it). History cleanup is optional; rotation is the real fix.";

interface Ctx {
  file: string;
  structuralPath?: string;
  line?: number;
}

type Add = (f: Finding) => void;

function secretFinding(
  ctx: Ctx,
  ruleId: string,
  type: string,
  value: string,
  unlocks: string,
  confidence: Confidence,
  category: Finding["category"] = "secret",
): Finding {
  return {
    ruleId,
    severity: "critical",
    category,
    type,
    title: type,
    file: ctx.file,
    structuralPath: ctx.structuralPath,
    line: ctx.line,
    redacted: redact(value),
    unlocks,
    confidence,
    fixSteps: [ROTATE_FIRST, REMOVE_STEP, HISTORY_STEP],
  };
}

// ---------------------------------------------------------------------------
// Provider patterns (PRD 7.2 layer 1)
// ---------------------------------------------------------------------------

interface ProviderRule {
  ruleId: string;
  type: string;
  pattern: RegExp;
  unlocks: string;
}

const PROVIDER_RULES: ProviderRule[] = [
  { ruleId: "stripe-live-key", type: "Stripe live secret key", pattern: /\b[rs]k_live_[A-Za-z0-9]{16,}\b/g, unlocks: "Full Stripe account API access: charges, refunds, customer data." },
  { ruleId: "aws-access-key", type: "AWS access key ID", pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, unlocks: "AWS account access with whatever permissions that key has." },
  { ruleId: "github-token", type: "GitHub token", pattern: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{30,}\b/g, unlocks: "GitHub access as the token owner: repos, actions, possibly org data." },
  { ruleId: "gitlab-token", type: "GitLab token", pattern: /\bglpat-[A-Za-z0-9_-]{18,}\b/g, unlocks: "GitLab access as the token owner." },
  { ruleId: "npm-token", type: "npm token", pattern: /\bnpm_[A-Za-z0-9]{30,}\b/g, unlocks: "Publish packages to npm as you — supply-chain risk for your users." },
  { ruleId: "anthropic-key", type: "Anthropic API key", pattern: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g, unlocks: "Use your Anthropic account and spend your credits." },
  { ruleId: "openai-key", type: "OpenAI API key", pattern: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/g, unlocks: "Use your OpenAI account and spend your credits." },
  { ruleId: "google-api-key", type: "Google API key", pattern: /\bAIza[A-Za-z0-9_-]{30,}\b/g, unlocks: "Google Cloud APIs billed to your project." },
  { ruleId: "slack-token", type: "Slack token", pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g, unlocks: "Read/post in your Slack workspace as that app or user." },
  { ruleId: "private-key", type: "Private key", pattern: /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/g, unlocks: "Impersonate the key owner: SSH login, signing, or TLS identity." },
];

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    return JSON.parse(Buffer.from(padded, "base64").toString("utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

const JWT_RE = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g;

function scanProviders(text: string, ctx: Ctx, add: Add): void {
  for (const rule of PROVIDER_RULES) {
    for (const m of text.matchAll(rule.pattern)) {
      if (isPlaceholder(m[0])) continue;
      // Anthropic keys also match the OpenAI shape; anthropic rule runs first
      // and dedupe by redacted evidence removes the double-report.
      add(secretFinding(ctx, rule.ruleId, rule.type, m[0], rule.unlocks, "confirmed"));
    }
  }
  for (const m of text.matchAll(JWT_RE)) {
    const payload = decodeJwtPayload(m[0]);
    const role = typeof payload?.role === "string" ? payload.role : "";
    if (role === "service_role") {
      add(secretFinding(ctx, "supabase-service-role", "Supabase service-role key", m[0],
        "Full database access, bypasses row-level security. This is the master key.", "confirmed"));
    } else if (role === "anon") {
      add({
        ruleId: "supabase-anon-key", severity: "warning", category: "secret",
        type: "Supabase anon key", title: "Supabase anon key",
        file: ctx.file, structuralPath: ctx.structuralPath, line: ctx.line,
        redacted: redact(m[0]),
        unlocks: "Public by design IF row-level security is correct. Dangerous if RLS is off or permissive.",
        confidence: "confirmed",
        fixSteps: ["Check row-level security policies on every table before treating this as safe."],
      });
    } else {
      add(secretFinding(ctx, "jwt-token", "JWT / bearer token", m[0],
        "Act as whoever this token was issued to, until it expires.", "likely"));
    }
  }
}

// ---------------------------------------------------------------------------
// Shell-command analysis (PRD 7.2 layer 3) — the gap general scanners miss
// ---------------------------------------------------------------------------

const DSN_RE =
  /\b(postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|rediss|amqp|mariadb):\/\/([^:\s/@'"]+):([^@\s/'"]+)@/gi;

const COMMAND_SECRET_RES: { ruleId: string; type: string; re: RegExp; unlocks: string }[] = [
  {
    ruleId: "command-mysql-password",
    type: "Database password in command",
    re: /\bmysql\w*\b[^"'\n]*?\s-p([^\s"']{4,})/g,
    unlocks: "Direct login to your MySQL database.",
  },
  {
    ruleId: "command-password-flag",
    type: "Password in command flag",
    re: /--password[=\s]([^\s"']{4,})/g,
    unlocks: "Login to whatever service this command talks to.",
  },
  {
    ruleId: "command-env-password",
    type: "Password in command environment",
    re: /\b(?:PGPASSWORD|MYSQL_PWD|PGPASS|DATABASE_PASSWORD)=([^\s"']{4,})/g,
    unlocks: "Direct login to your database.",
  },
  {
    ruleId: "command-api-key-flag",
    type: "API key in command flag",
    re: /--(?:api[-_]?key|access[-_]?token|auth[-_]?token|token)[=\s]([^\s"']{8,})/g,
    unlocks: "API access as you to that service.",
  },
  {
    ruleId: "command-bearer",
    type: "Bearer token in command",
    re: /Authorization:\s*Bearer\s+([A-Za-z0-9._-]{12,})/gi,
    unlocks: "Act as whoever this token was issued to.",
  },
  {
    ruleId: "command-basic-auth",
    type: "Basic-auth password in command",
    re: /\bcurl\b[^"'\n]*?\s-u\s+([^\s:"']+):([^\s"']{4,})/g,
    unlocks: "Login to that service with username and password.",
  },
  {
    ruleId: "command-sshpass",
    type: "SSH password in command",
    re: /\bsshpass\s+-p\s*([^\s"']{4,})/g,
    unlocks: "SSH login to your server.",
  },
];

function scanCommand(text: string, ctx: Ctx, add: Add): void {
  for (const m of text.matchAll(DSN_RE)) {
    const password = m[3];
    if (isPlaceholder(password)) continue;
    add(secretFinding(ctx, "dsn-password", `Database password in ${m[1]} connection string`,
      password, "Direct login to your database from anywhere on the internet.",
      "confirmed", "command-secret"));
  }
  for (const rule of COMMAND_SECRET_RES) {
    for (const m of text.matchAll(rule.re)) {
      const value = m[2] ?? m[1];
      if (!value || isPlaceholder(value)) continue;
      add(secretFinding(ctx, rule.ruleId, rule.type, value, rule.unlocks, "likely", "command-secret"));
    }
  }
}

// ---------------------------------------------------------------------------
// Keyword-context assignments + MCP env (PRD 7.2 layer 4)
// ---------------------------------------------------------------------------

const KEYWORD_RE =
  /([\w-]*(?:password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key|client[_-]?secret)[\w-]*)\s*[:=]\s*["']?([^\s"',}\]]{6,})/gi;

function scanKeywordAssignments(text: string, ctx: Ctx, add: Add): void {
  for (const m of text.matchAll(KEYWORD_RE)) {
    const value = m[2];
    if (isPlaceholder(value)) continue;
    // Require some entropy or length so "password: hunter2" style docs and
    // short words don't flood the report; command rules catch short DB passwords.
    if (value.length < 10 && shannonEntropy(value) < 3) continue;
    add(secretFinding(ctx, "keyword-secret", `Secret assigned to "${m[1]}"`, value,
      "Whatever this credential protects — it was written in plain text.",
      value.length >= 16 ? "likely" : "possible"));
  }
}

/** A JSON string value sitting under a secret-looking key (MCP env blocks etc). */
function scanKeyedValue(key: string, value: string, ctx: Ctx, add: Add): void {
  if (!/(password|passwd|secret|token|api[_-]?key|credential|private)/i.test(key)) return;
  if (isPlaceholder(value) || value.length < 8) return;
  const inMcp = /mcp/i.test(ctx.file) || (ctx.structuralPath ?? "").includes("mcpServers");
  add(secretFinding(
    ctx,
    inMcp ? "mcp-env-secret" : "config-secret",
    inMcp ? "Secret in MCP server config" : `Secret in config key "${key}"`,
    value,
    inMcp
      ? "API/database access through this MCP server's credentials — anyone with the repo has them."
      : "Whatever this credential protects — it was written in plain text.",
    "likely",
  ));
}

// ---------------------------------------------------------------------------
// Authority rules (PRD 7.2 layer 5)
// ---------------------------------------------------------------------------

function authorityFinding(
  ctx: Ctx, ruleId: string, title: string, unlocks: string, fix: string,
  severity: Severity = "warning",
): Finding {
  return {
    ruleId, severity, category: "authority", type: title, title,
    file: ctx.file, structuralPath: ctx.structuralPath, line: ctx.line,
    unlocks, confidence: "confirmed", fixSteps: [fix],
  };
}

function scanAuthorityText(text: string, ctx: Ctx, add: Add): void {
  if (/\bBash\(\s*\*\s*\)/.test(text) || /"Bash"\s*[,}\]]/.test(text) && /allow/i.test(ctx.structuralPath ?? "")) {
    add(authorityFinding(ctx, "allow-all-bash", "Allow-all Bash permission",
      "The agent can run ANY shell command without asking — including ones that read or send your secrets.",
      "Replace allow-all with specific approved commands (for example Bash(npm test), Bash(git status))."));
  }
  if (/bypassPermissions|dangerouslySkipPermissions|dangerously-skip-permissions/.test(text)) {
    add(authorityFinding(ctx, "bypass-permissions", "Permission bypass enabled",
      "The agent skips approval prompts, so risky commands run silently.",
      "Turn permission bypass off and approve commands case by case.", "critical"));
  }
  if (/\b(?:curl|wget)\b[^|\n]*\|\s*(?:sudo\s+)?(?:sh|bash|zsh)\b/.test(text)) {
    add(authorityFinding(ctx, "risky-hook-pipe-shell", "Pipe-to-shell command (curl | sh)",
      "Runs whatever code that URL returns, with your permissions. If the URL is compromised, so are you.",
      "Download scripts first, read them, then run. Never pipe a URL straight into a shell.", "critical"));
  }
  if (/\brm\s+-rf\s+(?:\/|~|\$HOME|\.)/.test(text) && /allow|permission/i.test(ctx.structuralPath ?? text.slice(0, 0))) {
    add(authorityFinding(ctx, "preapproved-destructive", "Destructive command pre-approved",
      "A recursive delete is approved to run without asking.",
      "Remove destructive commands from approved lists."));
  }
  // Unpinned MCP servers: npx/uvx package with @latest or no version.
  const mcpCmd = text.match(/\b(?:npx|uvx|bunx)\b\s+(?:-y\s+|--yes\s+)?(@?[\w./-]+)(@[\w.-]+)?/);
  if (mcpCmd && (/mcp/i.test(ctx.file) || (ctx.structuralPath ?? "").includes("mcpServers"))) {
    const version = mcpCmd[2];
    if (!version || version === "@latest") {
      add(authorityFinding(ctx, "unpinned-mcp", "Unpinned MCP server package",
        "Every run downloads the newest version of this MCP server. A bad or hijacked release runs on your machine automatically.",
        "Pin an exact version (package@1.2.3) and update deliberately."));
    }
  }
}

// ---------------------------------------------------------------------------
// Structure-aware walk (PRD 7.2 layer 2)
// ---------------------------------------------------------------------------

function walkJson(value: unknown, path: string, file: string, add: Add): void {
  if (typeof value === "string") {
    const ctx: Ctx = { file, structuralPath: path || undefined };
    scanProviders(value, ctx, add);
    scanCommand(value, ctx, add);
    scanAuthorityText(value, ctx, add);
    const key = path.split(".").pop() ?? "";
    scanKeyedValue(key, value, ctx, add);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => walkJson(v, `${path}[${i}]`, file, add));
    return;
  }
  if (value && typeof value === "object") {
    // MCP server objects split command and args across fields; join them so
    // command analysis (unpinned package, --api-key value, DSNs) sees one line.
    const obj = value as Record<string, unknown>;
    if (typeof obj.command === "string" && Array.isArray(obj.args)) {
      const joined = [obj.command, ...obj.args.filter((a) => typeof a === "string")].join(" ");
      const ctx: Ctx = { file, structuralPath: path || undefined };
      scanCommand(joined, ctx, add);
      scanAuthorityText(joined, ctx, add);
    }
    for (const [k, v] of Object.entries(obj)) {
      walkJson(v, path ? `${path}.${k}` : k, file, add);
    }
  }
}

function scanTextLines(content: string, file: string, add: Add): void {
  const lines = content.split("\n");
  lines.forEach((lineText, i) => {
    const ctx: Ctx = { file, line: i + 1 };
    scanProviders(lineText, ctx, add);
    scanCommand(lineText, ctx, add);
    scanKeywordAssignments(lineText, ctx, add);
    scanAuthorityText(lineText, ctx, add);
  });
}

// ---------------------------------------------------------------------------
// Main scan
// ---------------------------------------------------------------------------

const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };

export function scanFiles(
  files: ScanFile[],
  options: { repoName?: string; scannedAt?: string } = {},
): ScanReport {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  const add: Add = (f) => {
    const key = [f.ruleId, f.file, f.structuralPath ?? f.line ?? "", f.redacted ?? f.title].join("|");
    if (seen.has(key)) return;
    seen.add(key);
    findings.push(f);
  };

  const targetFiles = files.filter((f) => isTargetFile(f.path));
  const gitignore = files.find((f) => f.path.toLowerCase().endsWith(".gitignore"));

  for (const file of targetFiles) {
    const lower = file.path.toLowerCase();
    if (lower.endsWith(".gitignore")) continue;

    // Hygiene: local-only file tracked in git.
    if (isLocalOnly(file.path) && file.tracked !== false) {
      add({
        ruleId: "tracked-local-file", severity: "warning", category: "hygiene",
        type: "Local-only file tracked in git",
        title: `Local-only file tracked in git: ${file.path}`,
        file: file.path,
        unlocks: "This file is meant to stay on your machine. In git, everyone with repo access reads it — including any secrets your agent saved in it.",
        confidence: "confirmed",
        fixSteps: [
          "Add it to .gitignore and remove it from git tracking (git rm --cached).",
          "If it ever contained a secret and the repo is public, rotate that secret first.",
        ],
      });
    }

    if (lower.endsWith(".json")) {
      try {
        walkJson(JSON.parse(file.content), "", file.path, add);
        continue;
      } catch {
        // fall through to line scan
      }
    }
    scanTextLines(file.content, file.path, add);
  }

  // Hygiene: missing gitignore protection for agent local files.
  const hasAgentFiles = targetFiles.some((f) => !f.path.toLowerCase().endsWith(".gitignore"));
  if (hasAgentFiles) {
    const gi = gitignore?.content ?? "";
    const missing = [".claude/settings.local.json", "CLAUDE.local.md", ".env"].filter(
      (entry) => !gi.includes(entry) && !gi.includes(entry.split("/").pop() ?? entry),
    );
    if (missing.length > 0) {
      add({
        ruleId: "missing-gitignore", severity: "warning", category: "hygiene",
        type: "Missing .gitignore protection",
        title: "Missing .gitignore protection for agent local files",
        file: ".gitignore",
        unlocks: `Without gitignore rules, ${missing.join(", ")} can be committed by accident — by you or by your agent.`,
        confidence: "confirmed",
        fixSteps: [`Add to .gitignore: ${missing.join(", ")}`],
      });
    }
  }

  findings.sort((a, b) =>
    SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
    a.file.localeCompare(b.file));

  const counts = {
    critical: findings.filter((f) => f.severity === "critical").length,
    warning: findings.filter((f) => f.severity === "warning").length,
    info: findings.filter((f) => f.severity === "info").length,
  };

  // Transparent score (PRD section 6).
  let score = 100;
  let criticalDeduction = 0;
  for (const f of findings) {
    if (f.severity === "critical" && f.category === "command-secret") criticalDeduction += 25;
    else if (f.severity === "critical") criticalDeduction += 35;
    else if (f.ruleId === "allow-all-bash") score -= 10;
    else if (f.ruleId === "tracked-local-file") score -= 10;
    else if (f.severity === "warning") score -= 5;
  }
  score = Math.max(0, score - Math.min(70, criticalDeduction));

  const verdict: ScanReport["verdict"] =
    counts.critical > 0 ? "Critical" : counts.warning > 0 ? "Warning" : "Clean";

  return {
    engineVersion: ENGINE_VERSION,
    rulesVersion: RULES_VERSION,
    repoName: options.repoName,
    scannedAt: options.scannedAt ?? new Date().toISOString(),
    filesScanned: targetFiles.length,
    score,
    verdict,
    counts,
    findings,
    summary: simpleSummary(counts, findings),
  };
}

function simpleSummary(
  counts: ScanReport["counts"],
  findings: Finding[],
): ScanReport["summary"] {
  if (counts.critical > 0) {
    const first = findings.find((f) => f.severity === "critical");
    return {
      whatHappened: `Your AI agent or config saved ${counts.critical} secret${counts.critical > 1 ? "s" : ""} in repo files${first ? ` (first: ${first.type} in ${first.file})` : ""}. Anyone who can see this repo can read ${counts.critical > 1 ? "them" : "it"}.`,
      howBad: first ? first.unlocks : "Someone else can use these secrets as you.",
      doThisNow:
        "1. Rotate (change) each secret in its provider dashboard first — deleting the file is not enough. 2. Give the fix prompt below to your AI. 3. Come back and re-check.",
    };
  }
  if (counts.warning > 0) {
    return {
      whatHappened: `No live secrets found, but ${counts.warning} risky setting${counts.warning > 1 ? "s" : ""} could cause a leak later.`,
      howBad: "These settings make a future leak or silent risky command more likely.",
      doThisNow: "Give the fix prompt below to your AI, then re-check.",
    };
  }
  return {
    whatHappened: "No leaked secrets or risky agent settings found in the files we checked.",
    howBad: "Nothing urgent. This checks agent files only — it is not a guarantee the whole repo is safe.",
    doThisNow: "Add the clean badge and re-check after big agent sessions.",
  };
}

// ---------------------------------------------------------------------------
// Fix-it prompt generator (PRD 6.7)
// ---------------------------------------------------------------------------

const AGENT_LABEL: Record<AgentKind, string> = {
  "claude-code": "Claude Code",
  cursor: "Cursor",
  codex: "Codex",
  "gemini-cli": "Gemini CLI",
  copilot: "GitHub Copilot",
  generic: "your coding agent",
};

export function fixPromptTerminalLine(agent: AgentKind): string {
  const instruction = "Read agentleak-fix.md and fix every issue in it, step by step";
  switch (agent) {
    case "claude-code": return `claude "${instruction}"`;
    case "codex": return `codex "${instruction}"`;
    case "gemini-cli": return `gemini "${instruction}"`;
    case "cursor": return `Open Cursor chat and paste: ${instruction}`;
    case "copilot": return `Open Copilot chat and paste: ${instruction}`;
    default: return `Paste the fix prompt into ${AGENT_LABEL[agent]} chat.`;
  }
}

export function generateFixPrompt(report: ScanReport, agent: AgentKind = "generic"): string {
  const lines: string[] = [];
  lines.push(`# AgentLeak fix prompt for ${AGENT_LABEL[agent]}`);
  lines.push("");
  lines.push(
    `AgentLeak scanned ${report.repoName ? `the repo "${report.repoName}"` : "this repo"} on ${report.scannedAt.slice(0, 10)} and found ${report.counts.critical} critical and ${report.counts.warning} warning issue(s). Fix every issue below, in order.`,
  );
  lines.push("");
  lines.push("## Hard rules");
  lines.push("- Never print, log, commit, or send any secret value. Findings below are redacted on purpose.");
  lines.push("- Do not invent new secrets. New values go in a local .env file that is gitignored; commit only .env.example with placeholders.");
  lines.push("- Ask me before any git history rewrite or force-push. Show me the diff before committing.");
  lines.push("- Rotating secrets in provider dashboards is MY manual step — you cannot do it. Remind me first, then do the repo cleanup.");
  lines.push("");
  lines.push("## Issues to fix (critical first)");
  report.findings.forEach((f, i) => {
    const where = f.structuralPath ? `${f.file} at ${f.structuralPath}` : f.line ? `${f.file} line ${f.line}` : f.file;
    lines.push("");
    lines.push(`### ${i + 1}. [${f.severity.toUpperCase()}] ${f.title}`);
    lines.push(`- Where: ${where}${f.redacted ? ` (evidence: ${f.redacted})` : ""}`);
    lines.push(`- Why it matters: ${f.unlocks}`);
    lines.push("- Steps:");
    f.fixSteps.forEach((s) => lines.push(`  - ${s}`));
  });
  lines.push("");
  lines.push("## After fixing");
  lines.push("- Search the repo again for the same patterns and confirm nothing is left.");
  lines.push("- Run the project's tests if they exist.");
  lines.push("- Summarise what you changed in simple English.");
  lines.push("- Tell me to go back to AgentLeak and click Re-check for my proof receipt.");
  return lines.join("\n");
}
