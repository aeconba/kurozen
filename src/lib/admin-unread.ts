"use client";

import { useEffect, useSyncExternalStore } from "react";
import { apiGet, serverMode } from "./api";

/** Unread team messages for the signed-in admin, polled while the panel is open. */
let unread = 0;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const refreshUnread = async () => {
  try {
    const result = await apiGet<{ unread: number }>("messages/unread");
    if (result.unread !== unread) {
      unread = result.unread;
      listeners.forEach((listener) => listener());
    }
  } catch {
    // Keep the last known number; a 401 is handled by the session store.
  }
};

const POLL_MS = 30_000;

export const useUnreadMessages = (enabled: boolean) => {
  useEffect(() => {
    if (!serverMode || !enabled) return;
    void refreshUnread();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshUnread();
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [enabled]);
  return useSyncExternalStore(
    subscribe,
    () => unread,
    () => 0,
  );
};
