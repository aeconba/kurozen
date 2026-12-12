"use client";

import type { PartRequest } from "./types";

/**
 * In the server build a customer has no account: the server hands back a secret key for each offer and part
 * request, and this browser keeps them. Whoever holds a key (this browser, or the saved link) can follow that
 * record; nobody can list other people's records by phone number.
 */
const KEY = "kurozen:kayitlarim";

export type MyRecords = {
  offers: Record<string, string>;
  requests: Array<{ request: PartRequest; key: string }>;
};

const empty = (): MyRecords => ({ offers: {}, requests: [] });

export const readMyRecords = (): MyRecords => {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Partial<MyRecords> | null;
    return {
      offers: parsed?.offers && typeof parsed.offers === "object" ? parsed.offers : {},
      requests: Array.isArray(parsed?.requests) ? parsed.requests : [],
    };
  } catch {
    return empty();
  }
};

const write = (records: MyRecords) => {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(records));
  } catch {
    // Without storage the customer can still use the saved link.
  }
};

export const rememberOffer = (id: string, key: string) => {
  const records = readMyRecords();
  write({ ...records, offers: { ...records.offers, [id]: key } });
};

export const forgetOffers = (ids: string[]) => {
  const records = readMyRecords();
  const offers = { ...records.offers };
  for (const id of ids) delete offers[id];
  write({ ...records, offers });
};

export const rememberRequest = (request: PartRequest, key: string) => {
  const records = readMyRecords();
  write({ ...records, requests: [{ request, key }, ...records.requests.filter((item) => item.request.id !== request.id)] });
};

export const forgetRequest = (id: string) => {
  const records = readMyRecords();
  write({ ...records, requests: records.requests.filter((item) => item.request.id !== id) });
};

export const clearMyRecords = () => {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
};

/** The link that opens an offer on any device. */
export const offerLink = (id: string, key: string) =>
  `${window.location.origin}${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/hesabim/teklif/?id=${encodeURIComponent(id)}&k=${encodeURIComponent(key)}`;
