"use client";

import { useSyncExternalStore } from "react";
import { apiGet, serverMode } from "./api";
import { isGoogleReviewUrl } from "./contact-links";
import { site } from "./site-config";
import { readMeeting, type MeetingSettings } from "./visits";

/**
 * What the server install offers: customer accounts (sign-up and sign-in by e-mailed code), SMS, the Cloudflare Turnstile site key, the contact links set in the
 * panel (WhatsApp, Google review) and whether customer e-mail is on. Read once per page load. In the browser-only
 * demo there is no server, so nothing is on.
 */
export type ServerConfig = {
  sms: boolean;
  /** Customer accounts: on when the install can send e-mail (the codes travel by mail). */
  accounts: boolean;
  turnstile: string | null;
  whatsapp: string | null;
  googleReview: string | null;
  mail: boolean;
  /** Ayarlar → Buluşma; null while visits are off. */
  meeting: MeetingSettings | null;
};

const OFF: ServerConfig = { sms: false, accounts: false, turnstile: null, whatsapp: null, googleReview: null, mail: false, meeting: null };
let value: ServerConfig | null = serverMode ? null : OFF;
let request: Promise<ServerConfig> | null = null;
const listeners = new Set<() => void>();

export const loadServerConfig = (): Promise<ServerConfig> => {
  if (value) return Promise.resolve(value);
  request ??= apiGet<ServerConfig>("auth/config")
    .catch(() => OFF)
    .then((config) => {
      value = {
        sms: config.sms === true,
        accounts: config.accounts === true,
        turnstile: typeof config.turnstile === "string" ? config.turnstile : null,
        // Values the site will put in links are checked again here; anything unexpected counts as not set.
        whatsapp: typeof config.whatsapp === "string" && /^905\d{9}$/.test(config.whatsapp) ? config.whatsapp : null,
        googleReview: typeof config.googleReview === "string" && isGoogleReviewUrl(config.googleReview) ? config.googleReview : null,
        mail: config.mail === true,
        meeting: readMeeting(config.meeting),
      };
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

/** True only when the server build has e-mail accounts (sign-in by e-mail code) switched on. */
export const useAccountsEnabled = () => useServerConfig()?.accounts === true;

/** The meeting days and slots the interest form offers: the panel's setting, or the demo's own (none). */
export const useMeeting = (): MeetingSettings | null => {
  const config = useServerConfig();
  return serverMode ? (config?.meeting ?? null) : site.meeting;
};

/** WhatsApp number and Google review link for the public site: from the panel's settings, or the demo's own. */
export const useSiteContact = (): { whatsapp: string | null; googleReview: string | null } => {
  const config = useServerConfig();
  if (!serverMode) return { whatsapp: site.whatsapp, googleReview: null };
  return { whatsapp: config?.whatsapp ?? null, googleReview: config?.googleReview ?? null };
};
