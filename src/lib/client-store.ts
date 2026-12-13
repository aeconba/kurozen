"use client";

import { useSyncExternalStore } from "react";
import { seedDb } from "./seed";
import { recordFavorite, recordListingView, upgradeDb } from "./domain";
import type { Db } from "./types";
import { serverMode } from "./api";
import { sendFavorite, sendView } from "./listing-stats";
import { clearFavoritePrices, forgetFavoritePrice, rememberFavoritePrice } from "./browser-lists";
import { getServerDb, serverMutate, useServerDb } from "./server-db";
import { createStoredValue } from "./stored-value";

/**
 * Demo veri katmanı: tüm veriler bu tarayıcının localStorage'ında tutulur.
 * Canlıya geçerken bu modül bir API istemcisiyle değiştirilmelidir (README).
 */

export const DB_KEY = "kurozen:db:v1";

const parseJson = <T,>(raw: string | null): T | null => {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

/* ---------------------------------- Data ---------------------------------- */

const dbValue = createStoredValue<Db>(DB_KEY, "local", (raw) => {
  const parsed = parseJson<Db>(raw);
  if (parsed?.version === 1) return upgradeDb(parsed);
  const seeded = seedDb(new Date());
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(seeded));
  } catch {
    // Storage unavailable (private mode); the demo still works for this page view.
  }
  return seeded;
});

/** The data every page reads: this browser's demo data, or in the server build the server's data. */
export const getDb = (): Db | null => (serverMode ? getServerDb() : dbValue.read());
export const useDb: () => Db | null = serverMode ? useServerDb : dbValue.useValue;

/** The demo data saved in this browser, without seeding sample data. Used to move it to the server. */
export const readLocalDemoDb = (): Db | null => {
  const parsed = parseJson<Db>(typeof window === "undefined" ? null : window.localStorage.getItem(DB_KEY));
  return parsed?.version === 1 ? upgradeDb(parsed) : null;
};

export class StorageFullError extends Error {
  constructor() {
    super("Tarayıcı depolama alanı doldu. Yönetim panelinden demo verilerini sıfırlayabilir ya da daha az fotoğraf ekleyebilirsin.");
  }
}

export const mutateDb = (update: (db: Db) => Db) => {
  if (serverMode) return serverMutate(update);
  const next = update(dbValue.read());
  try {
    dbValue.write(next);
  } catch (error) {
    if (error instanceof DOMException) throw new StorageFullError();
    throw error;
  }
  return next;
};

export const resetDb = () => dbValue.write(null);

/* --------------------------------- Session -------------------------------- */

/** The signed-in customer: account e-mail, name and the contact number for the sale. */
export type Account = { email: string; name: string; phone: string };
export type Session = Account & { since: string };

/** A session stored before e-mail accounts (phone only) is not a session any more. */
const readSession = (raw: string | null): Session | null => {
  const value = parseJson<Partial<Session>>(raw);
  return value && typeof value.email === "string" && typeof value.name === "string" && typeof value.phone === "string" && typeof value.since === "string"
    ? { email: value.email, name: value.name, phone: value.phone, since: value.since }
    : null;
};

const sessionValue = createStoredValue<Session | null>("kurozen:session", "local", readSession);

const noopSubscribe = () => () => {};

/** False during static render and hydration, true afterwards. */
export const useHydrated = () =>
  useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

/** `ready` is false until the stored session has been read in the browser. */
export const useSession = () => {
  const ready = useHydrated();
  const session = sessionValue.useValue();
  return { ready, session: ready ? session : null };
};

export const getSession = () => sessionValue.read();
/** Signs in, or refreshes the stored account (a changed name or number) while keeping when the session began. */
export const signIn = (account: Account) => {
  const current = getSession();
  const since = current?.email === account.email ? current.since : new Date().toISOString();
  sessionValue.write({ email: account.email, name: account.name, phone: account.phone, since });
};
export const signOut = () => sessionValue.write(null);

/* ------------------------------- Admin (demo) ------------------------------ */

const adminValue = createStoredValue<{ since: string } | null>("kurozen:admin-demo", "local", (raw) =>
  parseJson<{ since: string }>(raw),
);

export const useAdminDemo = () => adminValue.useValue();
export const enterAdminDemo = () => adminValue.write({ since: new Date().toISOString() });
export const leaveAdminDemo = () => adminValue.write(null);

/* ------------------------------ Small flags ------------------------------- */

const noticeValue = createStoredValue<boolean>("kurozen:storage-notice", "local", (raw) => raw === "true");
export const useStorageNoticeSeen = () => noticeValue.useValue();
export const markStorageNoticeSeen = () => noticeValue.write(true);

/* ------------------------------- Offer draft ------------------------------ */

export const OFFER_DRAFT_KEY = "kurozen:offer-draft";

/* ------------------------- Optional marketing consent ---------------------- */

/** Ticari elektronik ileti izni: isteğe bağlıdır, hizmet onaylarından ayrı tutulur ve geri alınabilir. */
export type MarketingConsent = { granted: boolean; updatedAt: string };

const consentValue = createStoredValue<Record<string, MarketingConsent>>("kurozen:tei-izin", "local", (raw) =>
  parseJson<Record<string, MarketingConsent>>(raw) ?? {},
);

export const useMarketingConsents = () => consentValue.useValue();

export const setMarketingConsent = (phone: string, granted: boolean) =>
  consentValue.write({ ...consentValue.read(), [phone]: { granted, updatedAt: new Date().toISOString() } });

/* -------------------------------- Favorites -------------------------------- */

/** Listing ids the visitor saved, newest first. Kept only in this browser; no account needed. */
const favoritesValue = createStoredValue<string[]>("kurozen:favoriler", "local", (raw) => {
  const parsed = parseJson<unknown>(raw);
  return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
});

export const useFavorites = () => favoritesValue.useValue();

/** Returns true when the listing is now a favorite. The price it had is kept, so a later drop can be shown. */
export const toggleFavorite = (listingId: string, price?: number) => {
  const current = favoritesValue.read();
  const isFavorite = current.includes(listingId);
  favoritesValue.write(isFavorite ? current.filter((id) => id !== listingId) : [listingId, ...current]);
  if (isFavorite) forgetFavoritePrice(listingId);
  else if (price !== undefined) rememberFavoritePrice(listingId, price);
  if (serverMode) {
    sendFavorite(listingId, !isFavorite);
    return !isFavorite;
  }
  try {
    mutateDb((db) => recordFavorite(db, listingId, !isFavorite));
  } catch {
    // The counter is best effort; the visitor's own favorite list is already saved.
  }
  return !isFavorite;
};

/* ---------------------------------- Views ---------------------------------- */

const VIEWED_KEY = "kurozen:goruntulenen";

/** Counts one view per listing per browser tab session, so refreshing does not inflate the number. */
export const recordView = (listingId: string) => {
  try {
    const seen = parseJson<string[]>(window.sessionStorage.getItem(VIEWED_KEY)) ?? [];
    if (seen.includes(listingId)) return;
    window.sessionStorage.setItem(VIEWED_KEY, JSON.stringify([...seen, listingId]));
    if (serverMode) return sendView(listingId);
    mutateDb((db) => recordListingView(db, listingId));
  } catch {
    // Storage unavailable: skip counting rather than break the page.
  }
};

export const clearFavorites = () => {
  favoritesValue.write(null);
  clearFavoritePrices();
};
