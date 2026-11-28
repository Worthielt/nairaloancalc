# NairaLoanCalc.ng

Independent loan calculators and consumer-education site for Nigerians. Built with Astro + Node.js.

- **Pages** are pre-built to static HTML at build time, so Google sees full content and every page loads fast.
- **Blog** (`/blog`) is rendered on the server for each request from WordPress at `cms.nairaloancalc.ng`. A newly published post appears within 5 minutes, no rebuild needed.
- **Calculations** run in the visitor's browser (nothing is uploaded) and are covered by automated tests.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Install dependencies (Node **22.23.4 or newer** required) |
| `npm run dev` | Local development server at http://localhost:4321 |
| `npm test` | Run the 51 calculation tests (loan maths + 2026 PAYE) |
| `npm run build` | Build the site into `dist/` |
| `npm run seo-check` | Audit every built page: title, description, canonical, single H1, valid structured data, no duplicates |
| `npm run verify` | Test + build + SEO audit — run before every deploy |
| `npm start` | Run the production server (`node server.mjs`, after `npm run build`) |

## Where things live

| File | Purpose |
|---|---|
| `src/lib/finance.ts` | Loan engine: annuity, flat, grace periods, APR/EAR (IRR), affordability, payoff |
| `src/lib/tax.ts` | PAYE under the Nigeria Tax Act 2025 |
| `src/lib/tools.ts` | All calculators: fields, presets, results, page copy, FAQs, old-URL redirects |
| `src/data/site.ts` | **Business identity (placeholders!) and market rates (MPR, lending rates, T-bill)** |
| `src/data/lenders.ts` | Loan app fact sheets with sources and `verifiedOn` dates |
| `src/content/guides/*.md` | Evergreen guides (edit in Markdown) |
| `src/pages/` | All other pages |
| `src/lib/wp.ts` | WordPress (headless CMS) client for the blog |

## Before launch — owner checklist

1. **Business identity** — replace every `PLACEHOLDER` in `src/data/site.ts` (company, CAC RC number, address, WhatsApp). These show in the footer, About, Privacy and Terms.
2. **Verify lenders** — for each entry in `src/data/lenders.ts`, check the live FCCPC register (https://fccpc.gov.ng/digital-lenders) and the app's Google Play listing, update the figures, and set `verifiedOn: 'YYYY-MM-DD'`.
3. **Market rates** — update `MARKET` in `src/data/site.ts` after each CBN MPC meeting.
4. Set `lastReviewed` in `src/data/site.ts` whenever you review content.
5. Run `npm run verify`.

## Deploying on Hostinger (Node.js web app)

1. hPanel → **Websites → Create site → Web App → Import your Git repository**, and pick `Worthielt/nairaloancalc`, branch `main`.
2. Build and output settings:
   - Framework preset: **Express** (a backend preset). Do **not** pick the frontend "Astro" preset: it serves files as a static site and you get **403 Forbidden**, because the pages are built into `dist/client` and the blog needs the running server.
   - Node version: **24.x**. Astro needs Node 22.23.4 or newer, so 18.x and 20.x fail, and an older 22.x can fail too.
   - Root directory: `./` (leave empty)
   - Package manager: npm
   - Build command: `npm run build`
   - Entry file: `server.mjs`
   - Environment variables: `WP_URL=https://cms.nairaloancalc.ng` (optional, it is the default). Hostinger sets `PORT` itself, and the app listens on all interfaces by default.
3. If a deploy fails, open **Manage site → Deployments → the failed row → Build logs**. Runtime errors are under **Runtime logs**, or in File Manager at `domains/nairaloancalc.ng/hbuilds/current/nodejs/stderr.log`.
4. Point the `nairaloancalc.ng` domain at the Node.js app, and make sure SSL (HTTPS) is on.
5. Redirect `www.nairaloancalc.ng` → `nairaloancalc.ng` in hPanel so Google sees a single address.

Old URLs from the AI Builder site (e.g. `/tools/compare`, `/tools/digital`, `/login`, `/faq`) send **301 redirects** to their new pages, so existing Google rankings carry over.

## Setting up the blog CMS (WordPress at cms.nairaloancalc.ng)

1. hPanel → create subdomain `cms.nairaloancalc.ng` → install **WordPress** (one click).
2. WordPress → **Settings → Permalinks** → "Post name".
3. WordPress → **Settings → Reading** → tick **"Discourage search engines from indexing this site"**. This stops Google indexing the CMS copy; only `nairaloancalc.ng/blog/...` should be indexed.
4. Optional: install **Yoast SEO**. Its meta description is used automatically as the post's description on the main site.
5. Write and **Publish** as normal. Set a featured image, category and excerpt for best results.
6. Check: `https://cms.nairaloancalc.ng/wp-json/wp/v2/posts` should return JSON. The post appears at `https://nairaloancalc.ng/blog/<post-slug>` within 5 minutes.

Blog posts are listed in `/sitemap-blog.xml` and the RSS feed `/blog/rss.xml` automatically. If WordPress is down, the blog shows a friendly message (posts already viewed are served from cache) and the rest of the site keeps working.

Security note: post HTML from WordPress is shown as-is on the main site, so only give WordPress editor accounts to people you trust, and keep WordPress and its plugins updated.

## Google Search Console (after launch)

1. Add the property `https://nairaloancalc.ng` (Domain verification via DNS is simplest).
2. Submit both sitemaps: `https://nairaloancalc.ng/sitemap-index.xml` and `https://nairaloancalc.ng/sitemap-blog.xml`.
3. Use **URL Inspection → Request indexing** on the homepage and top calculators.
4. Check **Pages** and **Enhancements** (Breadcrumbs, FAQ) for errors after a week.
