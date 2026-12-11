"use client";

/**
 * Logo splash shown on a full page load (first visit, refresh) and around sign-in / sign-out.
 * The overlay markup is server-rendered in the root layout so it is visible before hydration;
 * these helpers only flip its `data-state` attribute.
 */

export const SPLASH_ID = "kz-splash";
/** Shortest time the splash stays visible, so quick loads don't flash it on and off. */
const MIN_VISIBLE_MS = 650;
/** Time the overlay needs to fade in before the page under it changes. */
const FADE_IN_MS = 180;
/** Never keep the overlay up longer than this, even if a navigation never reports back. */
const MAX_VISIBLE_MS = 4000;

let shownAt = 0;
let hideTimer: number | undefined;
let failsafeTimer: number | undefined;
let pendingNavigation = false;

const element = () => document.getElementById(SPLASH_ID);

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

const setState = (state: "visible" | "hidden", label?: string) => {
  const node = element();
  if (!node) return;
  node.dataset.state = state;
  node.setAttribute("aria-busy", String(state === "visible"));
  const text = node.querySelector<HTMLElement>("[data-splash-label]");
  if (text && label) text.textContent = label;
};

/** Hides the overlay once it has been visible for at least the minimum time. */
export const hideSplash = (visibleSince = shownAt) => {
  window.clearTimeout(hideTimer);
  window.clearTimeout(failsafeTimer);
  pendingNavigation = false;
  const remaining = Math.max(0, visibleSince + MIN_VISIBLE_MS - performance.now());
  hideTimer = window.setTimeout(() => setState("hidden"), remaining);
};

const showSplash = (label: string) => {
  window.clearTimeout(hideTimer);
  window.clearTimeout(failsafeTimer);
  shownAt = performance.now();
  setState("visible", label);
  failsafeTimer = window.setTimeout(() => hideSplash(), MAX_VISIBLE_MS);
};

/**
 * Covers an auth state change with the splash: shows the logo, runs `change` (update the session,
 * start the navigation) and hides it again after the next route has rendered.
 */
export const runAuthTransition = async (label: string, change: () => void) => {
  showSplash(label);
  if (!prefersReducedMotion()) await wait(FADE_IN_MS);
  pendingNavigation = true;
  const before = window.location.pathname;
  change();
  // Same page (nothing to wait for): finish after the minimum time.
  await wait(0);
  if (window.location.pathname === before) window.setTimeout(() => pendingNavigation && hideSplash(), 400);
};

/** Called by the splash controller whenever the route changes. */
export const onRouteRendered = () => {
  if (pendingNavigation) hideSplash();
};

/** Hides the boot splash after first load, waiting briefly for web fonts so text doesn't shift under it. */
export const finishBootSplash = async () => {
  const node = element();
  if (!node || node.dataset.state !== "boot") return;
  await Promise.race([document.fonts?.ready ?? Promise.resolve(), wait(1200)]);
  // performance.now() counts from navigation start, so a slow load adds no extra wait.
  hideSplash(0);
};
