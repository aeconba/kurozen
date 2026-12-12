"use client";

import { useEffect, useSyncExternalStore } from "react";
import { apiGet, apiPost, serverMode } from "./api";
import { useDb } from "./client-store";
import { statsOf } from "./domain";

/**
 * Favorite and view counts. In the demo build they live in this browser's data; in the server build they come
 * from the API, which counts every visitor and shows view counts only to a signed-in admin.
 */
export type ShownStats = { favorites: number; views: number | null };

type Cached = { favorites: number; views?: number };

const cache = new Map<string, Cached>();
const pending = new Set<string>();
let flushTimer: ReturnType<typeof setTimeout> | undefined;
let version = 0;
const listeners = new Set<() => void>();

const notify = () => {
  version += 1;
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const BATCH = 100;

const flush = async () => {
  flushTimer = undefined;
  const ids = [...pending];
  pending.clear();
  for (let start = 0; start < ids.length; start += BATCH) {
    const chunk = ids.slice(start, start + BATCH);
    try {
      const { stats } = await apiGet<{ stats: Record<string, Cached> }>("stats/get", { ids: chunk.join(",") });
      for (const id of chunk) cache.set(id, stats[id] ?? { favorites: 0 });
    } catch {
      // Counts are decoration: on failure show zero rather than retrying in a loop.
      for (const id of chunk) if (!cache.has(id)) cache.set(id, { favorites: 0 });
    }
  }
  notify();
};

const request = (ids: string[]) => {
  for (const id of ids) if (!cache.has(id)) pending.add(id);
  if (pending.size && !flushTimer) flushTimer = setTimeout(() => void flush(), 30);
};

/** Drops cached counts, for example after an admin signs in and may now see view counts. */
export const resetServerStats = () => {
  cache.clear();
  notify();
};

/** Returns a lookup for the given listings. Fetches missing server counts in one batched request. */
export const useListingStats = (ids: string[]) => {
  const db = useDb();
  useSyncExternalStore(
    subscribe,
    () => version,
    () => 0,
  );
  const key = ids.join(",");
  useEffect(() => {
    if (serverMode && key) request(key.split(","));
  }, [key]);
  return (id: string): ShownStats => {
    if (!serverMode) {
      const local = db ? statsOf(db, id) : { views: 0, favorites: 0 };
      return { favorites: local.favorites, views: local.views };
    }
    const cached = cache.get(id);
    return { favorites: cached?.favorites ?? 0, views: cached?.views ?? null };
  };
};

export const useListingStat = (id: string) => useListingStats([id])(id);

/* --------------------------------- Writes --------------------------------- */

export const sendView = (listingId: string) => {
  void apiPost("stats/view", { listing: listingId }).then(
    () => {
      const cached = cache.get(listingId);
      if (cached?.views !== undefined) {
        // Refetch so an admin sees the server's deduplicated number rather than a guess.
        cache.delete(listingId);
        request([listingId]);
      }
    },
    () => undefined,
  );
};

export const sendFavorite = (listingId: string, on: boolean) => {
  const cached = cache.get(listingId);
  if (cached) {
    cache.set(listingId, { ...cached, favorites: Math.max(0, cached.favorites + (on ? 1 : -1)) });
    notify();
  }
  void apiPost<{ favorites: number }>("stats/favorite", { listing: listingId, on }).then(
    ({ favorites }) => {
      cache.set(listingId, { ...(cache.get(listingId) ?? {}), favorites });
      notify();
    },
    () => undefined,
  );
};
