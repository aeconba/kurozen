/**
 * Talks to the PHP API in server/api. It is used only when the site is built with NEXT_PUBLIC_API_BASE
 * (the cPanel build). The GitHub Pages build has no server, so it keeps the browser-only demo behaviour.
 */
import type { SmsStatus } from "./server-db";

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE ?? "").replace(/\/$/, "");

/** True when this build has a real server behind it. */
export const serverMode = API_BASE !== "";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Query = Record<string, string | number | undefined>;

const unauthorizedListeners = new Set<() => void>();

/** Called whenever the server answers 401, so the admin panel can show the login screen again. */
export const onUnauthorized = (listener: () => void) => {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
};

export const apiUrl = (route: string, query: Query = {}) => url(route, query);

const url = (route: string, query: Query = {}) => {
  const params = new URLSearchParams({ r: route });
  for (const [key, value] of Object.entries(query)) if (value !== undefined) params.set(key, String(value));
  return `${API_BASE}/?${params}`;
};

const send = async <T>(input: string, init: RequestInit): Promise<T> => {
  let response: Response;
  try {
    response = await fetch(input, { credentials: "same-origin", cache: "no-store", ...init });
  } catch {
    throw new ApiError(0, "Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.");
  }
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok) {
    if (response.status === 401) unauthorizedListeners.forEach((listener) => listener());
    throw new ApiError(response.status, data?.error ?? "Beklenmeyen bir sorun oluştu.");
  }
  return data as T;
};

export const apiGet = <T>(route: string, query?: Query) => send<T>(url(route, query), { method: "GET" });

/** POST JSON, or a Blob (photo upload) sent as the raw body. */
export const apiPost = <T>(route: string, body: unknown = {}, query?: Query) =>
  send<T>(url(route, query), {
    method: "POST",
    headers: {
      "content-type": body instanceof Blob ? body.type || "application/octet-stream" : "application/json",
      "x-kurozen": "1",
    },
    body: body instanceof Blob ? body : JSON.stringify(body),
  });

/* ---------------------------------- Types --------------------------------- */

export type AdminUser = {
  id: number;
  username: string;
  displayName: string;
  mustChangePassword: boolean;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  /** Where new offers, requests and interests are announced; null when not set. */
  email?: string | null;
  notify?: boolean;
  /** Mobile number for admin SMS (5xxxxxxxxx); null when not set. */
  phone?: string | null;
  /** Two-step sign-in with an authenticator app is on. */
  twoFactor?: boolean;
};

export type Message = { id: number; from: number; to: number; body: string; createdAt: string; readAt: string | null };

export type Conversation = { user: AdminUser; last: Message | null; unread: number };

export const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : "Beklenmeyen bir sorun oluştu. Biraz sonra tekrar dene.";

/* -------------------------------- Settings -------------------------------- */

export type MailStatus = {
  configured: boolean;
  transport: "mail" | "smtp" | null;
  from: string | null;
  /** Customer e-mails switched on in the panel. */
  customersOn: boolean;
  changedBy: string | null;
  changedAt: string | null;
};

export type NotifyEventSetting = { key: string; label: string; audience: "customer" | "admin"; sms: boolean; mail: boolean };

export type NotificationLogEntry = {
  channel: "sms" | "mail";
  purpose: string;
  record: string | null;
  status: "sent" | "failed" | "skipped";
  detail: string;
  at: string;
};

export type SettingsResponse = {
  contact: { whatsapp: string | null; googleReview: string | null };
  sms: SmsStatus;
  mail: MailStatus;
  limits: { smsDaily: number; mailHourly: number };
  meeting: import("./visits").MeetingSettings | null;
  events: NotifyEventSetting[];
  log: NotificationLogEntry[];
};
