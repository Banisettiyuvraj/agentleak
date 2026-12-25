# Payments setup — Lifetime checkout (Slice 5)

Goal: sell **Lifetime, $29 one-time ($19 launch, first 500; India ₹999 later)**
globally from India, without handling card data or registering for VAT/sales
tax in every country. That means a **merchant of record (MoR)**: the provider
is the legal seller, collects/remits global sales tax & VAT, handles chargebacks
and invoices, and pays Yuvii out.

> Fees/eligibility below are from third-party comparisons checked
> **26 Dec 2026** (sources at the bottom). Providers change pricing and
> country support — **verify every number on the provider's own pricing page
> at signup** before committing. This doc is a decision aid, not tax advice;
> Indian income-tax/GST treatment of payouts needs a CA check before the
> first payout lands (an MoR does not remove Yuvii's own Indian tax duties).

## Comparison for an India-based seller

| | Dodo Payments | Lemon Squeezy | Paddle |
|---|---|---|---|
| Merchant of record | Yes | Yes | Yes |
| New India-based sellers | Yes (individuals with PAN reported) | **No — closed new store sign-ups 16 Nov 2026; stops processing 31 Mar 2027** | Yes |
| Headline fee | 4% + 40¢ (US cards/wallets) | 5% + 50¢ | 5% + 50¢ flat |
| Surcharges | +1.5% international cards/methods; +0.5% subscriptions (n/a for one-time Lifetime); India INR/UPI 4% + 15¢ (+intl fee); PayPal/BNPL +3% | +1.5% non-US buyer, +1.5% PayPal, +0.5% subscriptions | None listed — rate is all-in |
| Refund / dispute fees | $1 / $30 | provider terms | no refund fee listed / $20 chargeback |
| License keys built in | **Yes** — entitlement with activation limit, public activate/validate/deactivate endpoints | Yes (but see shutdown) | **No — build/buy your own license server** |
| UPI for Indian buyers | Yes (+ RuPay) | Limited | Yes on INR prices |
| Payouts to India | Twice monthly (4th/18th default), $50–100 threshold; USD/GBP/EUR wallets, **no INR payout**; $5 fee under $1,000, $25 USD SWIFT reported | Twice monthly; bank outside US 1%, PayPal 3% capped $30 | Monthly by 15th, $100 minimum; SWIFT (~$15) or Payoneer; **no INR payout** |
| Tax handling | Global sales tax/VAT collected + filed by MoR | Same | Same, 200+ jurisdictions |
| Maturity | Young, India-founder popular | Stripe-owned but shutting down | Longest track record, B2B SaaS standard |

Rough keep on a $29 Lifetime sale (before payout/FX fees, verify at signup):
Dodo US card ≈ $29 − (4% + 40¢) = **$27.44**; Dodo non-US card ≈ **$27.01**;
Paddle ≈ $29 − (5% + 50¢) = **$27.05** everywhere. At $19 launch: Dodo US
≈ $17.84, Paddle ≈ $17.55. Differences are small; license keys + UPI +
individual-seller onboarding matter more at our scale.

## Recommendation

**Dodo Payments first.** Reasons: accepts India-based individual sellers,
built-in license keys (Lifetime needs them; Paddle would force a separate
license server), UPI/RuPay for the later ₹999 India price, lower headline fee,
twice-monthly payouts. Risks: younger company, stacked surcharges, no INR
payout (USD SWIFT/FX cost), payout fees under $1,000.

**Paddle is the fallback** if Dodo onboarding/pricing disappoints at signup:
mature, flat all-in rate, strong tax compliance — but monthly payouts and
no license keys means extra backend work.

**Lemon Squeezy is out**: new sign-ups closed Nov 2026 and processing stops
31 Mar 2027 per multiple Dec 2026 reports. Do not build on it.

## Exact setup steps (Yuvii, once ready to open checkout)

1. Sign up at the chosen provider as an individual seller based in India;
   complete KYC (PAN etc.) in their dashboard only — never send ID documents
   or bank details through chat.
2. Verify on their official pricing page: transaction fee + surcharges,
   payout schedule/threshold/fees to India, refund/dispute fees, and that
   one-time digital products with license keys are allowed for your account.
3. Create product **“AgentLeak Lifetime”**: one-time price **$19** (launch;
   raise to $29 after 500 sales — use a launch discount/coupon or second
   price so early buyers keep $19), license-key entitlement enabled
   (sensible activation limit, e.g. 3 devices), delivery email with key.
4. Set refund terms in the provider dashboard to match `web/refund.html`
   (no voluntary refunds; statutory rights unaffected) and link Terms /
   Privacy / Refund pages from checkout if the provider allows.
5. Add the India price later as a separate INR price/product (₹999, UPI)
   once global checkout is proven.
6. Do a **test purchase** (provider test mode, then one real $19 purchase
   refunded/kept per policy) and confirm: key delivered, webhook/license
   validation works, payout details correct.

## What Yuvii provides back (public values only)

- Provider name → `PAYMENT_PROVIDER` in `web/config.ts`
- Hosted checkout URL → `CHECKOUT_URL`
- Public product ID (if any) → `PAYMENT_PRODUCT_ID`
- Optional public support/waitlist email → `WAITLIST_EMAIL`

**Never** paste provider secret keys, webhook secrets, or bank details into
chat or this repo. Secrets belong only in the future backend's environment
variables (Student Pack hosting), set by Yuvii in that dashboard.

## Entitlement + enforcement design (backend, next step after checkout)

Today the site is static: license entry is a display-only stub
(`web/pricing.ts`) and metering counters are display-only
(`web/closure.ts`). Nothing is gated, and safety features never will be.

When checkout opens, add a small backend (portable, Student Pack hosting):

1. Provider webhook (signed) → record order + license status; or validate
   key on demand via provider license API from the backend (secret key
   server-side only).
2. Backend issues a signed entitlement token tied to account/email;
   client stores token, server verifies on metered-feature runs.
3. Per-account metered counters (5 free uses each; one finished run counts,
   opening a tool doesn't). Lifetime removes metered limits.
4. Fair-use anti-abuse rate limits for everyone, free and Lifetime alike.
5. Refund/chargeback webhook → revoke entitlement + license.
6. Never gated, even at 0 uses: critical findings, basic fix steps,
   fix-it prompt, rotation guidance, re-check after fixing a critical leak.

## Sources checked 26 Dec 2026 (third-party; verify officially at signup)

- https://www.whatsthestack.com/compare/dodo-payments-vs-paddle
- https://founderpayouts.com/provider/dodo-payments/
- https://founderpayouts.com/provider/lemon-squeezy/
- https://hamichi.dev/guides/lemon-squeezy-shutdown-migration/
- https://devmixa.com/software/paddle/
