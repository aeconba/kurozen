import { useSyncExternalStore } from "react";

type Listener = () => void;

/** A small observable value backed by Web Storage, safe to read with useSyncExternalStore. */
export const createStoredValue = <T,>(key: string, area: "local" | "session", parse: (raw: string | null) => T) => {
  let cache: { value: T } | null = null;
  const listeners = new Set<Listener>();
  const storage = () => (area === "local" ? window.localStorage : window.sessionStorage);

  const read = (): T => {
    if (!cache) {
      let raw: string | null = null;
      try {
        raw = storage().getItem(key);
      } catch {
        raw = null;
      }
      cache = { value: parse(raw) };
    }
    return cache.value;
  };

  const emit = () => listeners.forEach((listener) => listener());

  const onStorage = (event: StorageEvent) => {
    if (event.key !== key && event.key !== null) return;
    cache = null;
    emit();
  };

  const subscribe = (listener: Listener) => {
    listeners.add(listener);
    if (listeners.size === 1) window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) window.removeEventListener("storage", onStorage);
    };
  };

  /** Throws when the browser refuses to store (e.g. quota exceeded). */
  const write = (value: T | null) => {
    if (value === null) storage().removeItem(key);
    else storage().setItem(key, JSON.stringify(value));
    cache = null;
    emit();
  };

  const useValue = () => useSyncExternalStore(subscribe, read, () => null);

  return { read, write, subscribe, useValue };
};
