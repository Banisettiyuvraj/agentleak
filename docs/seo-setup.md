# SEO setup — AgentLeak

Site: https://banisettiyuvraj.github.io/agentleak/ (GitHub Pages, static).
On-page SEO is implemented in the repo (unique titles/descriptions ≤160
chars, canonicals, OG/Twitter cards with `og-image.png`, JSON-LD
SoftwareApplication/WebSite/FAQPage/BreadcrumbList, sitemap with lastmod,
robots.txt welcoming search + AI crawlers, `llms.txt`, expanded checker
pages, unified header/footer, custom `404.html` with `noindex`).
Legal pages are indexable on purpose (trust signals; sitemap priority 0.3)
rather than `noindex`.

What remains is account-side: verify the site in Search Console + Bing,
submit the sitemap, then earn links/content. Steps below.

## 1. Google Search Console (do first)

1. Go to https://search.google.com/search-console and sign in with the
   Google account that should own the property.
2. Add property → **URL prefix** → `https://banisettiyuvraj.github.io/agentleak/`
   (Domain property needs DNS control, which a github.io subdomain does not
   give you; URL-prefix is the right choice until a custom domain lands).
3. Verify ownership. Two methods work on GitHub Pages:
   - **HTML file (recommended):** download the `google<hash>.html` file
     Google gives you, put it in `web/`, add its filename to the copy list
     in `scripts/build-web.mjs`, push, wait for Pages deploy, then click
     Verify. Keep the file forever — removing it un-verifies the property.
   - **HTML tag:** paste Google's `<meta name="google-site-verification"
     content="…">` into the `<head>` of `web/index.html`, push, deploy,
     Verify. Simpler, but only verifies while the tag stays on the home page.
4. Sitemaps (left menu) → submit `sitemap.xml`.
5. URL Inspection → paste the home URL → **Request indexing**. Repeat for
   the three checker pages. This can speed first indexing from weeks to days,
   but is not a guarantee.
6. Check back weekly: Pages report (indexed count), Queries (what people
   actually searched), and any "Alternate page with proper canonical" noise.

When the Student Pack custom domain lands: add a new Domain property
(DNS TXT verification), 301-redirect or set canonicals to the new domain,
update `sitemap.xml`/`robots.txt`/canonical/OG URLs, and use Search
Console's Change of Address tool.

## 2. Bing Webmaster Tools (10 minutes, feeds DuckDuckGo/Copilot too)

1. https://www.bing.com/webmasters → sign in.
2. **Import from Google Search Console** (fastest — reuses verification), or
   add the URL-prefix site manually and verify with the XML file / meta tag
   method the same way as above.
3. Submit `https://banisettiyuvraj.github.io/agentleak/sitemap.xml`.
4. Use URL Submission for the home + checker pages (small daily quota).

## 3. AI search (ChatGPT, Perplexity, Claude, Gemini)

- `robots.txt` explicitly allows GPTBot, OAI-SearchBot, ChatGPT-User,
  ClaudeBot, Claude-SearchBot, PerplexityBot, Google-Extended and CCBot.
- `llms.txt` summarises what AgentLeak is, key facts and canonical links
  for AI crawlers (a convention, not a standard — helpful, not magic).
- FAQ content + FAQPage JSON-LD give answer engines quotable, accurate text.
- Being cited follows being indexed + linked; there is no separate submit
  button that guarantees AI answers will mention AgentLeak.

## 4. Target keywords (mapped to pages)

| Keyword cluster | Page |
|---|---|
| github secret scanner, ai coding agent api key leak, check git for leaked secrets | `/` |
| claude code secret leak, settings.local.json committed, claude code api key leaked | `claude-code-settings-leak-checker.html` |
| cursor mcp.json secret, cursor api key leak, .cursor/mcp.json env | `cursor-mcp-secret-checker.html` |
| mcp config secret scanner, .mcp.json hardcoded api key, mcp server credentials | `mcp-config-secret-scanner.html` |
| agentleak (brand) | `/`, `about.html` |

Long-tail intent beats head terms at this size: "should I commit
.claude/settings.local.json", "PGPASSWORD in settings.local.json",
"rotate leaked supabase service role key" — answer these in content below.

## 5. Content roadmap (one useful post at a time)

Publish as static pages under the same header/footer (add to sitemap +
build copy list), or on DEV/Hashnode with canonical back to the site:

1. "I scanned public repos for Claude Code settings leaks — what I found"
   (only with real, aggregated, redacted data; never publish live secrets
   or shame named repos without notifying owners).
2. "Should you commit .claude/settings.local.json? No — here's why"
3. "MCP config secrets: env vars done right for Cursor and Claude Code"
4. "AgentLeak vs Gitleaks vs GitHub secret scanning" (honest comparison;
   recommend using both).
5. "You leaked a key. The first 30 minutes" (rotate-first playbook).
6. Benchmark post once Gitleaks/TruffleHog are actually run on the corpus
   (see `docs/benchmark.md` — never invent competitor numbers).

## 6. Backlink plan

Use `docs/launch-sites.md` as the checklist. Highest value first:
Show HN, Product Hunt, DevHunt, Peerlist, Indie Hackers, DEV article,
Reddit (r/SideProject, r/ClaudeAI, r/cursor), SaaSHub, AlternativeTo,
awesome-list PRs (awesome-claude-code, awesome-mcp-servers), Chrome Web
Store listing linking back once submitted. Each launch post should link
the most relevant checker page, not just the home page.

## 7. Honest timeline expectations

- Indexing: days to a few weeks after sitemap submission on a brand-new
  github.io subdomain with no backlinks.
- Ranking for competitive terms ("github secret scanner"): months, and
  only with content + links; brand and long-tail checker queries come first.
- A custom domain + consistent launching will help more than any meta tag.
- Watch Search Console Queries monthly; double down on queries already
  getting impressions (position 8–20) with better content on that page.
