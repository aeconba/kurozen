"use client";

import { useEffect, useSyncExternalStore } from "react";
import { apiGet, apiPost, onUnauthorized, serverMode, type AdminUser } from "./api";
import { enterAdminDemo, leaveAdminDemo, useAdminDemo } from "./client-store";
import { resetServerStats } from "./listing-stats";

/**
 * The signed-in admin in server mode. The session itself is an HttpOnly cookie the browser never reads;
 * this only mirrors what the server last said. The local admin flag is kept in step so public pages
 * (for example the listing page) know to show admin tools.
 */
export type AdminSession = { status: "loading" } | { status: "signed-out" } | { status: "signed-in"; user: AdminUser };

let state: AdminSession = { status: "loading" };
let checked = false;
const listeners = new Set<() => void>();

const setState = (next: AdminSession) => {
  const wasSignedIn = state.status === "signed-in";
  state = next;
  if (wasSignedIn !== (next.status === "signed-in")) resetServerStats();
  if (next.status === "signed-in") enterAdminDemo();
  if (next.status === "signed-out") leaveAdminDemo();
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

if (typeof window !== "undefined") onUnauthorized(() => setState({ status: "signed-out" }));

export const refreshAdminSession = async () => {
  checked = true;
  try {
    const { user } = await apiGet<{ user: AdminUser | null }>("auth/me");
    setState(user ? { status: "signed-in", user } : { status: "signed-out" });
  } catch {
    setState({ status: "signed-out" });
  }
};

const loadingState: AdminSession = { status: "loading" };

export const useAdminSession = () => {
  useEffect(() => {
    if (serverMode && !checked) void refreshAdminSession();
  }, []);
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => loadingState,
  );
};

/** Replaces the signed-in admin after they changed their own profile. */
export const setAdminUser = (user: AdminUser) => {
  if (state.status === "signed-in") setState({ status: "signed-in", user });
};

export const currentAdmin = () => (state.status === "signed-in" ? state.user : null);

/** Returns "code" when the account has two-step sign-in: the session opens only after adminVerifyCode. */
export const adminLogin = async (username: string, password: string): Promise<"signed-in" | "code"> => {
  const result = await apiPost<{ user?: AdminUser; twoFactor?: boolean }>("auth/login", { username, password });
  if (result.twoFactor || !result.user) return "code";
  setState({ status: "signed-in", user: result.user });
  return "signed-in";
};

/** Second step: a code from the authenticator app or a backup code. */
export const adminVerifyCode = async (code: string) => {
  const { user } = await apiPost<{ user: AdminUser }>("auth/2fa/verify", { code });
  setState({ status: "signed-in", user });
  return user;
};

export const adminChangePassword = async (current: string, next: string) => {
  const { user } = await apiPost<{ user: AdminUser }>("auth/password", { current, next });
  setState({ status: "signed-in", user });
  return user;
};

export const adminLogout = async () => {
  try {
    await apiPost("auth/logout");
  } finally {
    setState({ status: "signed-out" });
  }
};

/** Whether to show admin tools on public pages: the demo flag in the demo build, the real session otherwise. */
export const useIsAdmin = () => {
  const demo = useAdminDemo();
  const session = useAdminSession();
  return serverMode ? session.status === "signed-in" : Boolean(demo);
};
