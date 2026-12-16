# v0.23 PC Toplama Sihirbazı Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** A part-by-part PC builder at `/pc-toplama/` with a real-model catalog, compatibility checks, a system score, estimated FPS for popular games, saving to the account and sending as a build request; panel tools to add parts and game images.

**Architecture:** The built-in catalog is static TypeScript data (`src/lib/pc-catalog.ts`); all checks, score and FPS are pure functions in `src/lib/pc-wizard.ts` (unit-tested). The selection lives in the URL (`?p=`), so a build is shareable. The server stores only what cannot be static: panel-added parts (`pc-part` records, each CPU/GPU tied to a built-in "performance equivalent"), game images (setting `wizard_games`), customers' saved builds (`pc-build`, owner `c:<id>`, max 20) and the chosen parts on a build request (`parts` on `build-request`).

**Tech Stack:** Next.js static export, React 19, TypeScript, Vitest, PHP 8.1 + MySQL, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-16-blog-sihirbaz-vitrin-design.md` (row v0.23)

## Global Constraints

- No prices in the catalog; specs are manufacturer specs. Not literally 5000 parts.
- No game logos (trademark). Name cards; images only if the admin uploads them.
- Every FPS figure is labelled "tahmini, garanti değildir" with the method explained.
- Headings and buttons in title case (`titleCase`); the heading audit stays at 0.
- The demo (GitHub Pages) build works without a server: the wizard runs, saving and sending are hidden.
- Nav: "PC Sihirbazı" is a primary button on desktop and in the mobile menu.

## Review Focus

1. A shared `?p=` link with unknown or removed part ids: the ids are dropped silently, the page still opens.
2. F-series CPU without a graphics card: a "problem", not a crash or a zero FPS row.
3. A panel-added part whose equivalent is gone: treated as "no estimate", never as NaN.
4. A customer saving a 21st build or someone else's build id: 422 / 404.
5. `parts` on build requests: over 10 items or overlong labels: 422.

## Tasks

1. **Catalog + engine** (`pc-catalog.ts`, `pc-wizard.ts`, tests): types `PcPart` by slot (cpu, gpu, board, ram, storage, psu, case, cooler); `checkBuild(selection)` → checks (socket, memory type, form factor, cooler socket, box cooler missing, no display output, no storage/RAM, PSU vs need, B450/600-series BIOS note); `estimatePower`; `systemScore` (0–100 + tier); `estimateFps(game, cpu, gpu, ram, resolution, preset)`; `encodeSelection` / `decodeSelection`.
2. **Server** (`wizard.php`, builds `parts`, routes, `api-wizard-test.mjs`): `wizard/catalog` (GET public), `wizard/builds` (GET account), `wizard/save`, `wizard/delete`, `admin/pc-parts`, `admin/pc-part`, `admin/pc-part-delete`, `admin/game-image`; account deletion removes `pc-build`.
3. **Wizard UI** (`src/components/wizard/*`, `/pc-toplama/` page): slot list with picker dialog (search + filters), checks panel, score card, FPS grid with resolution/preset, share link, save, send (BuildRequestForm with `parts`).
4. **Account + panel** (Hesabım "Kayıtlı Sistemlerim", panel "PC Sihirbazı": parts and game images; build request views show the chosen parts).
5. **Nav, sitemap, e2e, release** (server e2e: pick parts, see problem, save, send, admin sees parts; desktop + mobile nav; screenshots; version 0.23.0; zip).
