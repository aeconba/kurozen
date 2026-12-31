# KurozenNews Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A KurozenNews section on the live site that a daily scheduled Claude session fills with Turkish PC-hardware news through a key-protected API.

**Architecture:** News are `records` rows of kind `news`, served by a new `server/api/lib/news.php`; a key (hash in `settings`) guards `news/ingest`. Static shells `/haberler/` and `/haberler/yazi/` load data client-side; `.htaccess` sends `/haberler/<slug>/` through `api/share.php` for titles, meta and `NewsArticle` data, as the blog does. The panel gets a KurozenNews page. After the owner deploys, the key is saved as an environment network secret and a daily scheduled task is created.

**Tech Stack:** PHP 8 + MariaDB (records table), Next.js 16 static export, React 19, Tailwind 4, Playwright e2e, Node API test scripts.

**Spec:** `docs/superpowers/specs/2026-12-31-kurozennews-design.md`

## Global Constraints

- Turkish UI copy; page and menu headings in title case as elsewhere; the slogan "Rule the dark." never appears in news.
- News body uses the blog Markdown subset (`parseMarkdown` in `src/lib/blog.ts`); no HTML reaches the page.
- Links in news (sources) are `https://` only, rendered with `rel="noopener noreferrer"` and `target="_blank"`.
- The key is never in code, repo, logs or chat; only its sha256 is stored (`settings.news_key_hash`).
- Every POST keeps `require_same_origin_post` (X-Kurozen: 1, JSON).
- Server-only like the blog: hidden in the GitHub Pages demo (`serverOnly: true`).
- Test scripts never run against the live site.

## Review Focus

1. A request with no key, a wrong key, or a key after "Yeni anahtar" replaced it must be refused (401) and write nothing.
2. The same source URL sent twice (or on two items in one call) must create one news item only.
3. Oversized or malformed items (title > 140, body > 8000, non-https source, unknown tag) are skipped with a reason, the rest of the batch still saved.
4. More than 12 items in 24 hours: the extra items are refused even with a valid key.
5. A hidden news item must 404 on `/haberler/<slug>/`, disappear from `news/list` and from the sitemap.

---

### Task 1: Server: news storage, ingest, public and panel API

**Files:**
- Create: `server/api/lib/news.php`
- Modify: `server/api/index.php` (require + routes), `server/api/lib/share.php` (news page + sitemap), `server/api/share.php` (`page=news`), `public/.htaccess` (rewrite `/haberler/<slug>/`), `scripts/php-router.php` (same rewrite locally)
- Test: `scripts/api-news-test.mjs` (new; added to the local suite runner)

**Interfaces:**
- Produces (JSON shapes the client uses):
  - `GET news/list` → `{ news: NewsSummary[] }`, newest first, published only. `NewsSummary = { id, slug, title, summary, tags: string[], brands: string[], sources: {name,url}[], publishedAt }`
  - `GET news/post&slug=` → `{ news: NewsSummary & { body: string, meaning: string } }` or 404
  - `POST news/ingest` (header `X-News-Key`) body `{ items: NewsInput[] }` → `{ created: {slug,title}[], skipped: {title,reason}[] }`. `NewsInput = { title, summary, body, meaning, tags, brands, sources }`
  - `POST news/ping` (header `X-News-Key`) → `{ ok: true, today: number, limit: 12 }`
  - `GET admin/news` → `{ news: (NewsSummary & {status, body, meaning})[], key: { set: boolean, createdAt: string|null }, lastIngest: { at: string, created: number } | null }`
  - `POST admin/news-status {id, status: "yayinda"|"gizli"}`, `POST admin/news-delete {id}`, `POST admin/news-key {}` → `{ key: string }` (shown once)
- Tags (fixed): `ekran-karti, islemci, anakart, ram, depolama, guc-kaynagi, monitor, dizustu, cevre-birimi, konsol, yazilim, genel`.

- [ ] **Step 1: Write `scripts/api-news-test.mjs`** with checks: ping without key 401; admin creates key (200, 64+ chars); ping with key 200; ingest 2 valid items → 2 created, slugs from titles (Turkish slugify); same source URL again → skipped "aynı kaynak"; invalid items (http source, 141-char title, unknown tag, empty sources) skipped with reasons while a valid one in the same batch is created; `news/list` shows them newest first without body; `news/post` returns body and meaning; old key after "Yeni anahtar" → 401; 13th item in 24h refused "günlük sınır"; admin hides one → list and post 404 for it, `/haberler/<slug>/` page 404, sitemap lacks it; `/haberler/<slug>/` page of a published item has `<title>…· Kurozen Gear` and `NewsArticle`; admin delete; non-admin `admin/news` 401; ingest without `X-Kurozen` 403.
- [ ] **Step 2: Run it** with `run-suite.sh config-mail.php scripts/api-news-test.mjs`. Expected: fails (routes missing).
- [ ] **Step 3: Implement `news.php`**: validation (`news_clean(array $in): array` throws `NewsSkip` with a Turkish reason), `news_slug` (reuse `blog_slug`, add `-2`, `-3` on clash), dedupe on normalized source URL (lowercase host, no query/fragment/trailing slash), key check with `hash_equals`, daily cap (count `news` records created in the last 24 h), `audit()` on key creation, status change and delete; `last ingest` kept in `settings.news_last_ingest` (JSON). Routes in `index.php`. Share page `share_news_page()` mirrors `share_post_page()` with `/haberler/yazi/index.html`, canonical `/haberler/<slug>/`, `NewsArticle`; sitemap adds published news. Rewrites in `.htaccess` and `php-router.php` (excluding `/haberler/yazi/`).
- [ ] **Step 4: Run the test.** Expected: all checks pass ("Tüm haber kontrolleri geçti.").
- [ ] **Step 5: Commit** `server/api/lib/news.php server/api/index.php server/api/lib/share.php server/api/share.php public/.htaccess scripts/php-router.php scripts/api-news-test.mjs`.

### Task 2: Site: KurozenNews pages, cover, menu

**Files:**
- Create: `src/lib/news.ts` (types, `newsTags` labels, `newsPath(slug)`), `src/lib/news.test.ts`, `src/app/(site)/haberler/page.tsx`, `src/app/(site)/haberler/yazi/page.tsx`, `src/components/news/news-list.tsx`, `src/components/news/news-card.tsx`, `src/components/news/news-cover.tsx`, `src/components/news/news-view.tsx`
- Modify: `src/lib/site-config.ts` (nav.more: `{ href: "/haberler/", label: "KurozenNews", description: "Donanım dünyasından günün haberleri", serverOnly: true }`), `src/components/site-footer.tsx` (link, server only), `src/app/sitemap.ts` if it lists static pages

**Interfaces:**
- Consumes: Task 1 JSON shapes.
- Produces: `newsPath(slug) => "/haberler/<slug>/"`; `NewsCover({ tags, brands, title, size })` draws a typographic cover (near-black panel, eagle watermark at low opacity, tag label, first brand large) with no external images.

- [ ] **Step 1: Write `src/lib/news.test.ts`**: `newsPath("rtx-5090-haberi")` → `/haberler/rtx-5090-haberi/`; `newsTags` has the 12 tags with Turkish labels; `coverBrand({brands: [], tags: ["ekran-karti"]})` falls back to the tag label.
- [ ] **Step 2: Run** `npx vitest run src/lib/news.test.ts`. Expected: fails (module missing).
- [ ] **Step 3: Implement** lib + components + pages. List page: heading "KurozenNews", one-line intro, tag filter chips (`?etiket=`), cards (cover, tag, date, title, summary). Detail: cover, title, date, tags, summary, body (`PostBody` parser), "Bu Ne Demek?" section, "Kaynaklar" list, the AI note, "Tüm haberler" link. Demo build: pages show "Haberler canlı sitede" empty state; menu items hidden.
- [ ] **Step 4: Run** vitest + `npx tsc --noEmit -p .`. Expected: pass.
- [ ] **Step 5: Commit.**

### Task 3: Panel: KurozenNews page

**Files:**
- Create: `src/app/yonetim/haberler/page.tsx`, `src/components/admin/admin-news.tsx`
- Modify: `src/components/admin/admin-shell.tsx` (item under Müşteriler after Blog: `/yonetim/haberler/`, label "KurozenNews", icon `Rss`, key `h`, serverOnly)

- [ ] **Step 1:** Add a server e2e step to `scripts/server-e2e.mjs`: admin opens KurozenNews, creates a key (shown once, copy button), the test posts 1 item to `news/ingest` with that key through `fetch`, the item shows in the panel and on `/haberler/` and `/haberler/<slug>/` (title, "Bu Ne Demek?", source link with https and `rel` noopener); admin hides it → gone from `/haberler/`; mobile menu and desktop "Daha Fazla" list KurozenNews.
- [ ] **Step 2: Run** server e2e. Expected: the new step fails.
- [ ] **Step 3: Implement** the panel page: key card (status, "Yeni anahtar oluştur" with a confirm that the old key stops working, key shown once with copy), last ingest line, news table (title link, tags, date, status, Gizle / Yayına al, Sil with named confirm).
- [ ] **Step 4: Run** server e2e and demo e2e. Expected: all steps pass.
- [ ] **Step 5: Commit.**

### Task 4: Version, docs, package

- [ ] Version `0.35.0`; README: KurozenNews section (what it is, how news arrive, key setup, daily limit, hide/delete, AI note), panel shortcut list.
- [ ] Full run: vitest, tsc, all 11 API suites, server e2e, demo e2e, both builds. Expected: all pass.
- [ ] Commit, push to `claude/beautiful-mendel-kzv0bm`; build the cPanel zip with the usual checks (no `api/config.php`, no demo page, no test files, version v0.35.0, PHP lint).

### Task 5: After the owner deploys v0.35.0 (needs the owner)

- [ ] Owner: Panel → KurozenNews → "Yeni anahtar oluştur", copy it.
- [ ] Claude: `get_environment`; `request_credential` for host `kurozen.tr`, header `X-News-Key`, no prefix. Owner pastes the key into the secure form.
- [ ] Claude: `POST https://kurozen.tr/api/?r=news/ping` with `X-Kurozen: 1` and JSON. Expected: `{"ok":true,...}`. If Cloudflare blocks it, stop and tell the owner which rule to relax.
- [ ] Claude: first real run by hand (3 news) to check the result on the live page together with the owner.
- [ ] Claude: `create_trigger` daily `CRON_TZ=Europe/Istanbul 47 10 * * *`, fresh session per run, standalone prompt (research last 24 h of PC hardware and brand news, read `news/list` to avoid repeats, write 3–5 items in Kurozen voice with sources, no slogan, no invented facts, mark leaks as "iddia", POST to `news/ingest`, report created/skipped).
