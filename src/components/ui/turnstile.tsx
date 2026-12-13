"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ApiError } from "@/lib/api";
import { loadServerConfig, useServerConfig } from "@/lib/server-config";

/*
 * Cloudflare Turnstile on public forms, only when the server install has a site key (config.php).
 * The widget stays invisible unless Cloudflare wants an interaction; each token works once, so callers
 * reset it after every send.
 */

type TurnstileApi = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const WAIT_MS = 20_000;

let scriptLoad: Promise<TurnstileApi> | null = null;

const loadScript = (): Promise<TurnstileApi> => {
  scriptLoad ??= new Promise<TurnstileApi>((resolve, reject) => {
    if (window.turnstile) {
      resolve(window.turnstile);
      return;
    }
    const script = Object.assign(document.createElement("script"), { src: SCRIPT_URL, async: true, defer: true });
    script.addEventListener("load", () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile"))));
    script.addEventListener("error", () => {
      scriptLoad = null;
      script.remove();
      reject(new Error("turnstile"));
    });
    document.head.append(script);
  });
  return scriptLoad;
};

export const TURNSTILE_FAILED = "Robot olmadığını doğrulayamadık. Sayfayı yenileyip tekrar dene.";

export type Turnstile = {
  /** Where the (usually invisible) widget goes; nothing when Turnstile is off. */
  widget: ReactNode;
  /** Resolves with a fresh token, or undefined when Turnstile is off. Throws if Cloudflare can't be reached. */
  token: () => Promise<string | undefined>;
  /** Call after each send: a token is single-use. */
  reset: () => void;
};

export const useTurnstile = (): Turnstile => {
  const config = useServerConfig();
  const siteKey = config?.turnstile ?? null;
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const widgetId = useRef<string | null>(null);
  const current = useRef<string | null>(null);
  const waiters = useRef<Array<(token: string | null) => void>>([]);
  const [failed, setFailed] = useState(false);
  const broken = useRef(false);

  const settle = useCallback((token: string | null) => {
    current.current = token;
    if (token === null) return;
    for (const waiter of waiters.current.splice(0)) waiter(token);
  }, []);

  useEffect(() => {
    if (!siteKey || !element) return;
    let cancelled = false;
    loadScript()
      .then((api) => {
        if (cancelled) return;
        widgetId.current = api.render(element, {
          sitekey: siteKey,
          appearance: "interaction-only",
          language: "tr",
          theme: "auto",
          callback: (token: string) => {
            setFailed(false);
            settle(token);
          },
          "expired-callback": () => settle(null),
          "error-callback": () => {
            settle(null);
            setFailed(true);
            for (const waiter of waiters.current.splice(0)) waiter(null);
          },
        });
      })
      .catch(() => {
        broken.current = true;
        setFailed(true);
        for (const waiter of waiters.current.splice(0)) waiter(null);
      });
    return () => {
      cancelled = true;
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = null;
      current.current = null;
    };
  }, [siteKey, element, settle]);

  const token = useCallback(async (): Promise<string | undefined> => {
    // A send right after the page opened may come before the server config: wait for it.
    const key = siteKey ?? (await loadServerConfig()).turnstile;
    if (!key) return undefined;
    if (current.current) return current.current;
    if (broken.current) throw new ApiError(422, TURNSTILE_FAILED);
    const token = await new Promise<string | null>((resolve) => {
      const timer = window.setTimeout(() => resolve(null), WAIT_MS);
      waiters.current.push((value) => {
        window.clearTimeout(timer);
        resolve(value);
      });
    });
    if (!token) throw new ApiError(422, TURNSTILE_FAILED);
    return token;
  }, [siteKey]);

  const reset = useCallback(() => {
    current.current = null;
    if (widgetId.current) window.turnstile?.reset(widgetId.current);
  }, []);

  const widget = siteKey ? (
    <div>
      <div ref={setElement} />
      {failed && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {TURNSTILE_FAILED}
        </p>
      )}
    </div>
  ) : null;

  return { widget, token, reset };
};
