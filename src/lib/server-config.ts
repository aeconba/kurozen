"use client";

import { useSyncExternalStore } from "react";
import { apiGet, serverMode } from "./api";

/**
 * What the server install offers: SMS sign-in (NetGSM configured) and the Cloudflare Turnstile site key.
 * Read once per page load. In the browser-only demo there is no server, so nothing is on.
 */
export type ServerConfig = { sms: boolean; turnstile: string | null };

const OFF: ServerConfig = { sms: false, turnstile: null };
let value: ServerConfig | null = serverMode ? null : OFF;
let request: Promise<ServerConfig> | null = null;
const listeners = new Set<() => void>();

export const loadServerConfig = (): Promise<ServerConfig> => {
  if (value) return Promise.resolve(value);
  request ??= apiGet<ServerConfig>("auth/config")
    .catch(() => OFF)
    .then((config) => {
      value = { sms: config.sms === true, turnstile: typeof config.turnstile === "string" ? config.turnstile : null };
      for (const listener of listeners) listener();
      return value;
    });
  return request;
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  void loadServerConfig();
  return () => listeners.delete(listener);
};

/** The server config, or null while it loads (server build only). */
export const useServerConfig = (): ServerConfig | null =>
  useSyncExternalStore(subscribe, () => value, () => (serverMode ? null : OFF));

/** True only when the server build has SMS sign-in configured. */
export const useSmsEnabled = () => useServerConfig()?.sms === true;
