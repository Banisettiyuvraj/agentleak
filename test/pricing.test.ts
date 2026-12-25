import test from "node:test";
import assert from "node:assert/strict";
import {
  LIFETIME_PRICE_USD,
  LIFETIME_LAUNCH_PRICE_USD,
  LIFETIME_LAUNCH_SEATS,
  FREE_USES_EACH,
  FREE_FOREVER_FEATURES,
  METERED_FEATURES,
  NEVER_BLOCKED,
  checkoutState,
  waitlistText,
  waitlistMailto,
  checkLicenseKeyShape,
  saveLicenseKeyDisplayOnly,
  loadLicenseKeyDisplayOnly,
  clearLicenseKeyDisplayOnly,
  featureAccessToday,
  type StorageLike,
} from "../web/pricing.ts";
import { CHECKOUT_URL, isCheckoutConfigured } from "../web/config.ts";

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

test("pricing model matches PRD: $29 lifetime, $19 launch x500, 5 free uses", () => {
  assert.equal(LIFETIME_PRICE_USD, 29);
  assert.equal(LIFETIME_LAUNCH_PRICE_USD, 19);
  assert.equal(LIFETIME_LAUNCH_SEATS, 500);
  assert.equal(FREE_USES_EACH, 5);
  assert.ok(FREE_FOREVER_FEATURES.some((f) => /critical findings/i.test(f)));
  assert.ok(FREE_FOREVER_FEATURES.some((f) => /fix it with your ai/i.test(f)));
  assert.equal(METERED_FEATURES.length, 6);
  assert.ok(NEVER_BLOCKED.some((f) => /critical/i.test(f)));
});

test("checkout stays launching-soon until a real https URL is configured", () => {
  const soon = checkoutState({ provider: "", checkoutUrl: "", productId: "", waitlistEmail: "" });
  assert.equal(soon.kind, "launching-soon");
  const bad = checkoutState({ provider: "X", checkoutUrl: "http://example.com/pay", productId: "", waitlistEmail: "" });
  assert.equal(bad.kind, "launching-soon");
  const open = checkoutState({ provider: "Dodo Payments", checkoutUrl: "https://checkout.example.com/abc", productId: "p1", waitlistEmail: "" });
  assert.deepEqual(open, { kind: "open", provider: "Dodo Payments", checkoutUrl: "https://checkout.example.com/abc" });
  // Repo config must not fake a checkout before Yuvii creates the product.
  assert.equal(CHECKOUT_URL, "");
  assert.equal(isCheckoutConfigured(), false);
});

test("waitlist text/mailto carry launch terms and no payment ask", () => {
  const text = waitlistText();
  assert.match(text, /\$19 launch for first 500/);
  assert.match(text, /\$29 one-time/);
  assert.equal(waitlistMailto(""), null);
  assert.equal(waitlistMailto("not-an-email"), null);
  const mailto = waitlistMailto("hello@example.com");
  assert.ok(mailto?.startsWith("mailto:hello@example.com?subject="));
});

test("license stub checks shape only and never grants entitlement", () => {
  assert.equal(checkLicenseKeyShape("").shapeOk, false);
  assert.equal(checkLicenseKeyShape("short").shapeOk, false);
  const ok = checkLicenseKeyShape("ABCD-1234-EFGH-5678");
  assert.equal(ok.shapeOk, true);
  assert.equal(ok.entitled, false);
  assert.match(ok.message, /display only/i);
  assert.match(ok.message, /nothing is unlocked/i);
});

test("license key display storage round-trips and clears", () => {
  const storage = new MemoryStorage();
  assert.equal(saveLicenseKeyDisplayOnly(storage, "bad").shapeOk, false);
  assert.equal(loadLicenseKeyDisplayOnly(storage), null);
  assert.equal(saveLicenseKeyDisplayOnly(storage, "ABCD-1234-EFGH").shapeOk, true);
  assert.equal(loadLicenseKeyDisplayOnly(storage), "ABCD-1234-EFGH");
  clearLicenseKeyDisplayOnly(storage);
  assert.equal(loadLicenseKeyDisplayOnly(storage), null);
});

test("metering today never blocks, safety features included", () => {
  for (const feature of [...METERED_FEATURES, ...NEVER_BLOCKED]) {
    assert.equal(featureAccessToday(feature).allowed, true);
  }
});
