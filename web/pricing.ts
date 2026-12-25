// AgentLeak Slice 5: pricing model, checkout state, entitlement groundwork.
//
// Honesty rules (PRD §8, §14):
// - Critical safety information is NEVER paywalled.
// - No payment account exists yet: checkout stays "launching soon" until a
//   real provider checkout URL is set in web/config.ts.
// - License-key entry here is a client-only display stub. It is NOT secure
//   and grants NO paid features. Real entitlement must be verified
//   server-side (provider license API / webhook + backend) before any
//   feature is actually gated or unlocked.

export const LIFETIME_PRICE_USD = 29;
export const LIFETIME_LAUNCH_PRICE_USD = 19;
export const LIFETIME_LAUNCH_SEATS = 500;
export const LIFETIME_PRICE_INR_LATER = 999;
export const FREE_USES_EACH = 5;

export const FREE_FOREVER_FEATURES: readonly string[] = [
  "Public repo scan by URL",
  "Extension repo check",
  "Local folder scan before you commit",
  "Check my Git basic scan, all your selected repos",
  "Critical findings shown fully (redacted) + risk scores",
  "Basic fix steps + simple-English report summary",
  "“Fix it with your AI” prompt (all findings + per finding, per agent/CLI, agentleak-fix.md)",
  "GitHub Action + open-source CLI",
  "Clean badge",
];

export const METERED_FEATURES: readonly string[] = [
  "Deep history + fork exposure scan",
  "Full analysed report PDF (timeline, blast radius)",
  "Rotation closure checklist + re-check + signed proof receipt",
  "Agency portfolio view + white-label client report",
  "Weekly monitoring alerts",
  "Saved report library + score history",
];

export const LIFETIME_FEATURES: readonly string[] = [
  "Unlimited use of every metered feature above",
  "Future updates included",
  "Pay once — no subscription, ever",
];

/**
 * Safety features that must never be blocked by metering or paywalls,
 * even after server-side enforcement exists (PRD §8 principle).
 */
export const NEVER_BLOCKED: readonly string[] = [
  "seeing critical findings",
  "basic fix steps",
  "fix-it prompt",
  "rotation guidance",
  "re-check after fixing a critical leak",
];

export interface CheckoutConfig {
  provider: string;
  checkoutUrl: string;
  productId: string;
  waitlistEmail: string;
}

export type CheckoutState =
  | { kind: "launching-soon"; message: string }
  | { kind: "open"; provider: string; checkoutUrl: string };

export function checkoutState(config: CheckoutConfig): CheckoutState {
  const url = config.checkoutUrl.trim();
  if (/^https:\/\//.test(url)) {
    return { kind: "open", provider: config.provider.trim() || "our payment provider", checkoutUrl: url };
  }
  return {
    kind: "launching-soon",
    message: "Lifetime launching soon — checkout is not open yet, and no card is asked today.",
  };
}

export function waitlistText(): string {
  return [
    "AgentLeak Lifetime waitlist",
    "",
    `Please tell me when Lifetime ($${LIFETIME_LAUNCH_PRICE_USD} launch for first ${LIFETIME_LAUNCH_SEATS} users, then $${LIFETIME_PRICE_USD} one-time) opens.`,
    "Name:",
    "GitHub username (optional):",
    "I mainly use AgentLeak for: (own repos / agency client repos)",
  ].join("\n");
}

export function waitlistMailto(email: string): string | null {
  const to = email.trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return null;
  return `mailto:${to}?subject=${encodeURIComponent("AgentLeak Lifetime waitlist")}&body=${encodeURIComponent(waitlistText())}`;
}

// ---------------------------------------------------------------------------
// Entitlement groundwork — DISPLAY ONLY, not secure.
//
// A license key typed into a static page can be faked by anyone editing
// localStorage, so this stub deliberately:
// - only checks the key's shape (so typos are caught),
// - stores it locally for display ("key saved on this device"),
// - grants NO features and unlocks nothing,
// - says so in the UI.
// Real flow later: provider issues key → our backend verifies it against
// the provider license API (or receives signed webhooks) → backend issues
// a signed entitlement token → server enforces metered limits. Safety
// features (NEVER_BLOCKED) stay free regardless.

export interface LicenseStubResult {
  shapeOk: boolean;
  /** Always false in the stub: client checks cannot grant entitlement. */
  entitled: false;
  message: string;
}

const LICENSE_SHAPE = /^[A-Za-z0-9]{4,}(-[A-Za-z0-9]{4,}){2,}$/;

export function checkLicenseKeyShape(raw: string): LicenseStubResult {
  const key = raw.trim();
  if (!key) {
    return { shapeOk: false, entitled: false, message: "Paste the license key from your purchase email first." };
  }
  if (!LICENSE_SHAPE.test(key)) {
    return {
      shapeOk: false,
      entitled: false,
      message: "That doesn't look like a license key (expected groups like XXXX-XXXX-XXXX). Check for missing characters.",
    };
  }
  return {
    shapeOk: true,
    entitled: false,
    message:
      "Key saved on this device for display only. Lifetime verification is not live yet, so nothing is unlocked by this check — real verification will happen server-side when checkout opens.",
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const LICENSE_KEY_STORAGE = "agentleak:license-key-display-only";

export function saveLicenseKeyDisplayOnly(storage: StorageLike, raw: string): LicenseStubResult {
  const result = checkLicenseKeyShape(raw);
  if (result.shapeOk) storage.setItem(LICENSE_KEY_STORAGE, raw.trim());
  return result;
}

export function loadLicenseKeyDisplayOnly(storage: StorageLike): string | null {
  return storage.getItem(LICENSE_KEY_STORAGE);
}

export function clearLicenseKeyDisplayOnly(storage: StorageLike): void {
  storage.removeItem(LICENSE_KEY_STORAGE);
}

/**
 * Metering enforcement design (not yet enforced):
 * - Today: display-only counters (web/closure.ts), nothing blocked.
 * - With backend: per-account counters, one finished run counts, opening a
 *   tool doesn't; lifetime entitlement removes metered limits; fair-use
 *   anti-abuse limits apply equally to everyone.
 * - Always: NEVER_BLOCKED safety features are never gated, even at 0 uses.
 */
export function featureAccessToday(_feature: string): { allowed: true; reason: string } {
  return {
    allowed: true,
    reason: "Metering is display-only until accounts + server-side entitlement launch; safety features are never blocked.",
  };
}
