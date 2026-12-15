# v0.19 İşletme paneli Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** The admin records what each device cost (purchase + extra costs) and sees, on an admin-only "Raporlar"
page, gross profit, stock waiting time, sales speed and a monthly summary.

**Architecture:** Cost lives in its own admin-only table `listing_costs` (never in the listing record, whose JSON is
served whole to the public by data/public, share pages and mail cards). Two endpoints read and write it. A pure
function `businessReport()` in `src/lib/business.ts` turns listings, sales, costs and offers into the report; the
page only renders it. Live site only (sales are server-only).

**Tech Stack:** Next.js 16 static export, React 19, TS, Vitest, PHP 8.1 + MySQL, Playwright.

**Spec:** the user's request ("Önerdiğin tüm özellikleri istiyorum… HEPSİNİ EN İYİ HALİYLE") and the v0.19 line agreed
in the session: cost in the device's private side; "Raporlar" with profit, stock waiting time, sales speed, monthly
summary; admin only.

## Global Constraints

- Cost must never reach a customer: not in data/public, passport, share HTML, build views, mails.
- Profit is "brüt kâr": sale price − purchase cost − extra cost, only for sales whose purchase cost is entered; the
  page says how many sales it rests on and that rent, tax etc. are not included. Nothing is estimated.
- Months and days in Europe/Istanbul.
- Preview (demo) build: no "Raporlar" link, no cost panel.

## Review Focus

- A listing deleted after it was costed: its cost row must not break the report.
- A sale without a cost: counted in revenue, not in profit; the profit line says on how many sales it rests.
- Stock days for a listing created as a draft long before publishing (createdAt is the only date): accepted, stated.
- Cost 0 (a gift / trade-in) is a real cost, not "missing".
- Sales recorded on the 1st of a month just after midnight Istanbul time fall in that month.

---

### Task 1: Cost storage and endpoints

**Files:** `server/api/lib/schema.php` (table, SCHEMA_VERSION 10), create `server/api/lib/costs.php`
(`admin_costs()`, `admin_cost_save()`), `server/api/index.php` (routes `GET admin/costs`, `POST admin/cost`),
`server/api/lib/security.php` (backup includes costs), `scripts/api-trust-test.mjs`.

- [ ] Tests: anonymous 401; validation (negative, non-integer, > 10M → 422; unknown listing 404); save/read; both
  empty removes; cost value absent from data/public, passport/view and the share page. RED, implement, GREEN.

### Task 2: Report maths

**Files:** create `src/lib/business.ts`, `src/lib/business.test.ts`.

**Interfaces:** `type ListingCost = { listingId: string; purchaseCost: number | null; extraCost: number; note: string; updatedAt: string }`;
`businessReport({ listings, sales, costs, offers, now }): BusinessReport` with `months` (last 12, newest first:
`month`, `sold`, `revenue`, `profit`, `profitSales`, `bought`, `paid`), `stock` (on sale, longest waiting first:
`listingId`, `title`, `price`, `days`, `cost`), `stockValue` (`price`, `cost`, `costed`, `count`), `speed`
(`medianDays`, `byCategory`).

- [ ] Tests for each Review Focus line. RED, implement, GREEN.

### Task 3: Cost panel and Raporlar page

**Files:** create `src/components/admin/cost-editor.tsx`, `src/components/admin/admin-reports.tsx`,
`src/app/yonetim/raporlar/page.tsx`; modify `admin-listing-editor.tsx`, `admin-shell.tsx` (nav, serverOnly),
`admin-command.tsx`.

- [ ] Server e2e: enter cost on the sold listing; Raporlar shows the month's revenue and profit and the stock
  table. Demo e2e: no "Raporlar" link, no "Maliyet" panel. RED, GREEN.

### Task 4: Version, docs, package

- [ ] package.json 0.19.0, README, KVKK not needed (no personal data), full suites, zip.
