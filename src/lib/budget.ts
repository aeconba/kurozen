import { builtInParts, type CpuPart, type GpuPart } from "./pc-catalog";
import type { Listing } from "./types";

/**
 * "Bütçeye Göre": complete systems on sale that fit a budget, and the PC Toplama Sihirbazı models a listing's
 * free-text processor and graphics card fields stand for. Matching only steers ranking and an optional link;
 * nothing is claimed about a listing that its own text does not say.
 */

export type BudgetKind = "hepsi" | "masaustu" | "dizustu";
export type BudgetQuery = { budget: number; kind: BudgetKind; gaming: boolean };

const STRETCH = 1.15;
const STRETCH_SHOWN = 3;
const BRAND_WORDS = new Set(["amd", "intel", "nvidia", "geforce", "radeon", "core"]);

/** Lower case, Turkish ı/İ folded, letters and digits split apart: "RTX3060 12GB" → rtx 3060 12 gb. */
const tokens = (text: string) =>
  text
    .toLocaleLowerCase("tr")
    .replace(/[ıİ]/g, "i")
    .replace(/([a-z])(\d)/g, "$1 $2")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** A catalog name's model tokens (brand words and the "12 gb" memory pair left out) and its memory tokens. */
const modelTokens = (name: string) => {
  const all = tokens(name);
  const memory: string[] = [];
  const model: string[] = [];
  all.forEach((token, index) => {
    if (token === "gb" || all[index + 1] === "gb") memory.push(token);
    else if (!BRAND_WORDS.has(token)) model.push(token);
  });
  return { model, memory };
};

type Matchable = { cpu: CpuPart; gpu: GpuPart };

/** The catalog model a free-text field names: every model token must appear; the most specific match wins. */
export const matchCatalogPart = <S extends keyof Matchable>(slot: S, text: string | undefined | null): Matchable[S] | null => {
  if (!text) return null;
  const have = new Set(tokens(text));
  let best: { part: Matchable[S]; score: number } | null = null;
  for (const part of builtInParts) {
    if (part.slot !== slot) continue;
    const { model, memory } = modelTokens(part.name);
    if (model.length === 0 || !model.every((token) => have.has(token))) continue;
    const score = model.length * 10 + (memory.length > 0 && memory.every((token) => have.has(token)) ? 1 : 0);
    if (!best || score > best.score) best = { part: part as Matchable[S], score };
  }
  return best?.part ?? null;
};

const text = (listing: Listing, key: string) => {
  const value = listing.attributes?.[key];
  return typeof value === "string" ? value : null;
};

const isSystem = (listing: Listing, kind: BudgetKind) =>
  kind === "masaustu" ? listing.category === "hazir-sistem" : kind === "dizustu" ? listing.category === "dizustu" : listing.category === "hazir-sistem" || listing.category === "dizustu";

/** The graphics performance index (RTX 3060 = 100) of a listing, 0 when it has no dedicated card or none is named. */
const gamingPower = (listing: Listing) => {
  if (listing.attributes?.dedicatedGpu === false) return 0;
  return matchCatalogPart("gpu", text(listing, "gpuModel"))?.perf ?? 0;
};

export const budgetPicks = (listings: Listing[], query: BudgetQuery): { fits: Listing[]; stretch: Listing[] } => {
  if (!(query.budget > 0)) return { fits: [], stretch: [] };
  const candidates = listings.filter((listing) => listing.status === "yayinda" && isSystem(listing, query.kind));
  const fits = candidates
    .filter((listing) => listing.price <= query.budget)
    .sort((a, b) => (query.gaming ? gamingPower(b) - gamingPower(a) : 0) || b.price - a.price);
  const stretch = candidates
    .filter((listing) => listing.price > query.budget && listing.price <= query.budget * STRETCH)
    .sort((a, b) => a.price - b.price)
    .slice(0, STRETCH_SHOWN);
  return { fits, stretch };
};

/** The wizard with the listing's processor and graphics card, so the visitor sees estimated FPS; null unless both are known. */
export const wizardLinkFor = (listing: Listing): string | null => {
  const cpu = matchCatalogPart("cpu", text(listing, "cpuModel"));
  const gpu = matchCatalogPart("gpu", text(listing, "gpuModel"));
  return cpu && gpu ? `/pc-toplama/?cpu=${cpu.id}&gpu=${gpu.id}` : null;
};

/** Real sales only (sample listings are left out), newest sale first. */
export const recentlySold = (listings: Listing[], limit: number): Listing[] =>
  listings
    .filter((listing) => listing.status === "satildi" && !listing.isSample)
    .sort((a, b) => (b.soldAt ?? b.updatedAt).localeCompare(a.soldAt ?? a.updatedAt))
    .slice(0, limit);
