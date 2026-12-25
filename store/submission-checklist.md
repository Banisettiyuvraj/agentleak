# Chrome Web Store submission checklist — AgentLeak v0.4.0

## Before you start (Yuvii, one-time)

- [ ] Google account you'll keep long-term (publisher identity is tied to it)
- [ ] Register as Chrome Web Store developer: https://chrome.google.com/webstore/devconsole
      → pay **US$5 one-time** registration fee (card required; fee is per developer account, not per extension)
- [ ] Verify contact email in the dashboard (Account section) — required before publishing
- [ ] Decide publisher display name (e.g. your name or "AgentLeak")

## Upload package

- [ ] `npm run build:extension` → `agentleak-extension.zip` (v0.4.0, ~18 KB)
- [ ] Dashboard → **Add new item** → upload the zip
- [ ] Confirm manifest parsed: name "AgentLeak — Check leaks", version 0.4.0,
      permissions `sidePanel` + `storage`, hosts github.com / api.github.com / raw.githubusercontent.com

## Store listing tab (copy from `store/listing.md`)

- [ ] Name, short description (117/132 chars), detailed description pasted
- [ ] Category: **Developer Tools** · Language: English
- [ ] Icon 128×128 (inside zip; dashboard may ask separately — `extension/icons/icon128.png`)
- [ ] Screenshots: upload all 4 `store/screenshot-*.png` (1280×800, synthetic, labelled Sample)
- [ ] Small promo tile: `store/promo-tile-440x280.png`
- [ ] Marquee promo tile (optional): `store/marquee-1400x560.png`
- [ ] Homepage URL: https://banisettiyuvraj.github.io/agentleak/
- [ ] Support URL: https://github.com/Banisettiyuvraj/agentleak/issues
- [ ] Official URL: leave blank until custom domain + Search Console verification

## Privacy practices tab (answers in `store/privacy-practices.md`)

- [ ] Single-purpose statement pasted
- [ ] Permission justification for every permission/host pasted
- [ ] Remote code: **No**
- [ ] Data-use: **no categories checked**, all 3 certifications checked
- [ ] Privacy policy URL: https://banisettiyuvraj.github.io/agentleak/privacy.html (must load publicly — verify in incognito)

## Distribution tab

- [ ] Visibility: **Public**
- [ ] Regions: **all regions** (default) — no reason to restrict; product is global, English UI
- [ ] Pricing: Free

## Submit + review expectations

- [ ] Click **Submit for review**. Choose "publish automatically after approval" unless you want a manual launch moment.
- Typical review: a few business days for a new developer + new item; can stretch to ~2–3 weeks if it goes to in-depth review (host permissions on github.com may trigger closer look). This is an expectation, not a guarantee.
- Watch the developer email for reviewer questions; answer with the exact text in `privacy-practices.md`.

## Common rejection risks + mitigations

| Risk | Mitigation already in pack |
| --- | --- |
| Broad host permissions | Only 3 GitHub hosts, each justified; no `<all_urls>` |
| "Website content" data disclosure mismatch | Explanation prepared in privacy-practices.md; local-only processing, nothing transmitted to developer |
| Single-purpose violation | One purpose stated; every feature maps to it |
| Misleading listing claims | Limits stated plainly (public repos, basic scan, clean ≠ guarantee); screenshots labelled Sample with fictional repo |
| Keyword stuffing / brand misuse | Names of Claude Code/Cursor etc. used descriptively ("works with"), not as product name or endorsement |
| Privacy policy missing/unreachable | Live URL, covers extension explicitly — re-verify before submit |
| Functionality broken for reviewer | Reviewer can test on any public repo with no account; auto-detect + button both work; folder scan needs no network |
| Remote code | None; all JS bundled |
| Name mismatch manifest vs listing | Keep listing name close to manifest name (see listing.md note) |

## After approval

- [ ] Copy the store listing URL (`https://chromewebstore.google.com/detail/<id>`)
- [ ] Update website extension section CTA from load-unpacked to store link
      (web/index.html extension section + README; keep load-unpacked as fallback note)
- [ ] Add store badge/link to README + launch posts; ask first users for ratings only after a successful scan (never incentivised)
- [ ] Future updates: bump version in `extension/manifest.json`, rebuild zip, upload as new package — review again each time, usually faster
- [ ] If rejected: read the exact policy cited, fix, reply/resubmit — do not create a duplicate listing
