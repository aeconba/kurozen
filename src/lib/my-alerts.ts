"use client";

import { useSyncExternalStore } from "react";

/**
 * Price alerts work like offers and part requests in the server build: the server hands back a secret key for each
 * alert and this browser keeps it, so only this device (or the signed-in phone) can see or remove that alert.
 * Stored per alert with its listing, so a listing page knows an alert is already set.
 */
const KEY = "kurozen:alarmlar";
const EVENT = "kurozen:alarmlar";

export type AlertKeys = Record<string, { listingId: string; key: string }>;

export const readAlertKeys = (): AlertKeys => {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "null");
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
    const keys: AlertKeys = {};
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value !== "object" || value === null) continue;
      const { listingId, key } = value as Record<string, unknown>;
      if (typeof listingId === "string" && typeof key === "string" && key.length > 0) keys[id] = { listingId, key };
    }
    return keys;
  } catch {
    return {};
  }
};

const write = (keys: AlertKeys) => {
  try {
    if (Object.keys(keys).length === 0) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(keys));
  } catch {
    // Without storage the alert still works; this device just cannot list it.
  }
  window.dispatchEvent(new Event(EVENT));
};

export const rememberAlert = (id: string, listingId: string, key: string) => {
  const keys = readAlertKeys();
  // One alert per listing on this device: a fresh one replaces an older key for the same listing.
  for (const [other, value] of Object.entries(keys)) if (value.listingId === listingId) delete keys[other];
  write({ ...keys, [id]: { listingId, key } });
};

export const forgetAlert = (id: string) => {
  const keys = readAlertKeys();
  delete keys[id];
  write(keys);
};

export const clearAlertKeys = () => write({});

export const alertKeyFor = (listingId: string): { id: string; key: string } | null => {
  const found = Object.entries(readAlertKeys()).find(([, value]) => value.listingId === listingId);
  return found ? { id: found[0], key: found[1].key } : null;
};

const subscribe = (callback: () => void) => {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
};

/** The raw stored string, so React compares snapshots cheaply; parse with readAlertKeys. */
const snapshot = () => {
  try {
    return window.localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
};

/** Re-renders when this device's alert keys change; the value is the stored text, use it as a dependency. */
export const useAlertKeysVersion = () => useSyncExternalStore(subscribe, snapshot, () => "");
