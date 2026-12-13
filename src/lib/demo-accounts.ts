"use client";

import type { Account } from "./client-store";
import { DEMO_SELLER_PHONE } from "./seed";

/**
 * DEMO accounts, kept in this browser only. The live site stores accounts on the server and never tells the
 * page whether an address has one; the demo has no server, so it looks the address up here.
 */
const ACCOUNTS_KEY = "kurozen:demo-accounts";

/** The sample seller's account: its offers are in the seed data. */
export const DEMO_ACCOUNT: Account = { email: "demo@example.com", name: "Demo Satıcı", phone: DEMO_SELLER_PHONE };

const readAccounts = (): Record<string, Account> => {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, Account>) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};

export const findDemoAccount = (email: string): Account | null =>
  email === DEMO_ACCOUNT.email ? DEMO_ACCOUNT : (readAccounts()[email] ?? null);

export const saveDemoAccount = (account: Account) => {
  if (account.email === DEMO_ACCOUNT.email) return;
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify({ ...readAccounts(), [account.email]: account }));
};
