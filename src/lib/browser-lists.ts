/**
 * Lists kept only in this browser (localStorage): nothing here is sent anywhere.
 */
import { fieldsFor, formatAttribute, templates } from "./attributes";
import { categoryLabel, conditionLabel, formatPrice } from "./labels";
import { createStoredValue } from "./stored-value";
import type { Listing } from "./types";

const FAVORITE_PRICES_KEY = "kurozen:favori-fiyat";

const readObject = (key: string): Record<string, unknown> => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
    return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

/** The price each favorite had when it was added, so the favorites page can say how much it dropped since. */
export const readFavoritePrices = (): Record<string, number> => {
  if (typeof window === "undefined") return {};
  const prices: Record<string, number> = {};
  for (const [id, price] of Object.entries(readObject(FAVORITE_PRICES_KEY))) {
    if (typeof price === "number" && Number.isFinite(price) && price > 0) prices[id] = price;
  }
  return prices;
};

const writeFavoritePrices = (prices: Record<string, number>) => {
  try {
    if (Object.keys(prices).length === 0) localStorage.removeItem(FAVORITE_PRICES_KEY);
    else localStorage.setItem(FAVORITE_PRICES_KEY, JSON.stringify(prices));
  } catch {
    // Storage full or blocked: the drop note is a nicety.
  }
};

export const rememberFavoritePrice = (id: string, price: number) => writeFavoritePrices({ ...readFavoritePrices(), [id]: price });

export const forgetFavoritePrice = (id: string) => {
  const { [id]: _removed, ...rest } = readFavoritePrices();
  writeFavoritePrices(rest);
};

export const clearFavoritePrices = () => writeFavoritePrices({});

/* ------------------------------ Recently viewed ----------------------------- */

export const MAX_RECENT = 8;

const idList = (raw: string | null): string[] => {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
};

const recentValue = createStoredValue<string[]>("kurozen:son-bakilanlar", "local", idList);

export const readRecentlyViewed = () => recentValue.read();
export const useRecentlyViewed = (): string[] => recentValue.useValue() ?? [];

/** Newest first, no repeats, at most MAX_RECENT. */
export const rememberViewed = (id: string) => {
  try {
    recentValue.write([id, ...recentValue.read().filter((item) => item !== id)].slice(0, MAX_RECENT));
  } catch {
    // Storage full or blocked: the strip just stays as it was.
  }
};

export const clearRecentlyViewed = () => recentValue.write(null);

/* -------------------------------- Compare list ------------------------------ */

export const MAX_COMPARE = 3;

const compareValue = createStoredValue<string[]>("kurozen:karsilastir", "local", idList);

export const readCompareList = () => compareValue.read();
export const useCompareList = (): string[] => compareValue.useValue() ?? [];

export const toggleCompare = (id: string): "added" | "removed" | "full" => {
  const current = compareValue.read();
  if (current.includes(id)) {
    compareValue.write(current.filter((item) => item !== id));
    return "removed";
  }
  if (current.length >= MAX_COMPARE) return "full";
  compareValue.write([...current, id]);
  return "added";
};

export const removeFromCompare = (ids: string[]) => compareValue.write(compareValue.read().filter((item) => !ids.includes(item)));
export const clearCompare = () => compareValue.write(null);

/* --------------------- "Birlikte al" list (several listings) -------------------- */

/** Same limit as the server's: one combined request covers 2 to 5 listings. */
export const MAX_BUNDLE = 5;

const bundleValue = createStoredValue<string[]>("kurozen:birlikte-al", "local", idList);

export const readBundleList = () => bundleValue.read();
export const useBundleList = (): string[] => bundleValue.useValue() ?? [];

export const toggleBundle = (id: string): "added" | "removed" | "full" => {
  const current = bundleValue.read();
  if (current.includes(id)) {
    bundleValue.write(current.filter((item) => item !== id));
    return "removed";
  }
  if (current.length >= MAX_BUNDLE) return "full";
  bundleValue.write([...current, id]);
  return "added";
};

export const removeFromBundle = (ids: string[]) => bundleValue.write(bundleValue.read().filter((item) => !ids.includes(item)));
export const clearBundle = () => bundleValue.write(null);

export type CompareRow = { label: string; values: string[]; differs: boolean };

const row = (label: string, values: string[]): CompareRow => ({ label, values, differs: new Set(values).size > 1 });
const EMPTY = "—";

/**
 * The comparison table: price, condition, brand and category, then every detail any of them has (in each category's
 * own order), then box, invoice and warranty. A detail no listing has is left out.
 */
export const compareRows = (listings: Listing[]): CompareRow[] => {
  const seen = new Set<string>();
  const details = listings
    .flatMap((listing) => fieldsFor([listing.category]))
    .filter((field) => (seen.has(field.key) ? false : (seen.add(field.key), true)))
    .filter((field) => listings.some((listing) => listing.attributes?.[field.key] !== undefined))
    .map((field) =>
      row(
        field.label,
        listings.map((listing) => {
          const value = listing.attributes?.[field.key];
          return value === undefined || !(templates[listing.category] ?? []).some((item) => item.key === field.key) ? EMPTY : formatAttribute(field, value);
        }),
      ),
    );
  return [
    row("Fiyat", listings.map((listing) => formatPrice(listing.price))),
    row("Kondisyon", listings.map((listing) => conditionLabel[listing.condition])),
    row("Marka", listings.map((listing) => listing.brand ?? EMPTY)),
    row("Kategori", listings.map((listing) => categoryLabel[listing.category])),
    ...details,
    row("Kutu", listings.map((listing) => (listing.hasBox ? "Var" : EMPTY))),
    row("Fatura", listings.map((listing) => (listing.hasInvoice ? "Var" : EMPTY))),
    row("Garanti", listings.map((listing) => (listing.warranty ? "Devam ediyor" : EMPTY))),
  ];
};
