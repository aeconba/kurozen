"use client";

import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

export const THEME_KEY = "kurozen:theme";

/**
 * Runs in <head> before first paint so the page never flashes the wrong theme.
 * Stored choice wins; otherwise the device preference is used.
 */
export const themeBootScript = `(function(){try{var s=localStorage.getItem("${THEME_KEY}");var d=s?s==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;var e=document.documentElement;e.classList.toggle("dark",d);e.style.colorScheme=d?"dark":"light";}catch(_){}document.addEventListener("gesturestart",function(v){v.preventDefault()},{passive:false});})();`;

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

const apply = (theme: Theme) => {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
  emit();
};

const storedTheme = (): Theme | null => {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === "dark" || value === "light" ? value : null;
  } catch {
    return null;
  }
};

const getTheme = (): Theme => (document.documentElement.classList.contains("dark") ? "dark" : "light");

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onSystemChange = (event: MediaQueryListEvent) => {
    if (!storedTheme()) apply(event.matches ? "dark" : "light");
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_KEY) apply(storedTheme() ?? (media.matches ? "dark" : "light"));
  };
  media.addEventListener("change", onSystemChange);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    media.removeEventListener("change", onSystemChange);
    window.removeEventListener("storage", onStorage);
  };
};

export const setTheme = (theme: Theme) => {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Preference just won't persist.
  }
  apply(theme);
};

/** `null` until hydrated. */
export const useTheme = () => useSyncExternalStore(subscribe, getTheme, () => null);
