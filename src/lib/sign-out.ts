"use client";

import { OFFER_DRAFT_KEY, signOut } from "./client-store";
import { clearPendingCode } from "./otp";
import { removePhotos } from "./photos";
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
