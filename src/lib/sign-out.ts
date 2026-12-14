"use client";

import { apiPost, serverMode } from "./api";
import { OFFER_DRAFT_KEY, signOut } from "./client-store";
import { clearPendingCode } from "./otp";
import { clearEmailProof } from "./email-proof";
import { clearMyRecords } from "./my-records";
import { clearAlertKeys } from "./my-alerts";
import { removePhotos } from "./photos";
import { clearServerPurchases, updateServerDb } from "./server-db";
import { runAuthTransition } from "./splash";
import type { Photo } from "./types";

/** Removes everything tied to the signed-in visitor on this device: session, pending code, unsent offer draft. */
export const clearDemoSession = () => {
  try {
    const raw = localStorage.getItem(OFFER_DRAFT_KEY);
    const draftPhotos = raw ? ((JSON.parse(raw) as { photos?: Photo[] }).photos ?? []) : [];
    if (draftPhotos.length > 0) void removePhotos(draftPhotos);
  } catch {
    // A broken draft is removed below either way.
  }
  localStorage.removeItem(OFFER_DRAFT_KEY);
  clearPendingCode();
  // Server build: the keys to this visitor's offers and requests go too, so the next person on this device
  // cannot open them. The saved tracking links keep working.
  clearMyRecords();
  clearAlertKeys();
  // The confirmed e-mail goes as well, so the next person cannot add that address to their own records.
  clearEmailProof();
  updateServerDb((db) => ({ ...db, offers: [], requests: [], interests: [], builds: [] }));
  clearServerPurchases();
  // Ends the SMS sign-in on the server too (the cookie is HttpOnly, so only the server can remove it).
  if (serverMode) void apiPost("customer/logout").catch(() => undefined);
  signOut();
};

/**
 * Signs out behind the logo splash, then lands on the home page with a confirmation.
 * DEMO: there is no server session to revoke; this only clears browser storage.
 */
export const signOutWithTransition = (navigate: (href: string) => void, notify: (message: string) => void) =>
  runAuthTransition("Çıkış yapılıyor", () => {
    clearDemoSession();
    navigate("/");
    notify("Çıkış yapıldı. Bu cihazdaki oturum bilgilerin silindi.");
  });
