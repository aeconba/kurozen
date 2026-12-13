"use client";

import { useSyncExternalStore } from "react";

/** True while the media query matches. False on the server and during hydration. */
export const useMediaQuery = (query: string) =>
  useSyncExternalStore(
    (listener) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", listener);
      return () => media.removeEventListener("change", listener);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );

/** Phones (below Tailwind's sm breakpoint). */
export const usePhone = () => useMediaQuery("(max-width: 639px)");
