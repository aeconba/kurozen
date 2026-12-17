"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { ApiError, apiGet, apiPost, errorText } from "./api";
import { getSession, leaveAdminDemo, signIn, signOut, useAdminDemo, type Account } from "./client-store";
import { emptyDb } from "./domain";
import { forgetBuilds, forgetInterests, forgetOffers, forgetRequest, readMyRecords } from "./my-records";
import { loadServerConfig } from "./server-config";
import type { Purchase } from "./aftersale";
import type { BuildProposalListing, BuildRequest, Db, Interest, Listing, Offer, PartRequest, Photo } from "./types";

/**
 * The server build's data. It keeps the same `Db` shape the pages already use, so every screen reads it
 * through `useDb()` unchanged:
 *  - visitors get the published listings, plus the offers, part requests and interests this browser holds keys for;
 *  - a signed-in admin gets everything, and every `mutateDb` is turned into a batch of record changes.
 * Admin writes are applied on screen at once and sent in order; if the server refuses one (for example the
 * record changed meanwhile), the data is reloaded from the server and the error is shown.
 */
type Scope = "admin" | "public";
type SyncStatus = "idle" | "saving" | "error";

/** Admin-only extras from the snapshot: whether SMS and e-mail are set up, and the latest send results. */
export type ServerNotification = { channel: "sms" | "mail"; purpose: string; record: string; status: "sent" | "failed" | "skipped"; detail: string; at: string };
/** The panel's SMS switch: SMS works only when configured in config.php and switched on. */
export type SmsStatus = { configured: boolean; on: boolean; changedBy: string | null; changedAt: string | null };
export type ServerMeta = {
  sms: boolean;
  smsStatus?: SmsStatus;
  mail: boolean;
  /** Customer e-mails are configured and switched on. */
  customerMail?: boolean;
  /** Records ("request:<id>") with a confirmed, subscribed customer address; the addresses stay on the server. */
  emailRecords?: string[];
  notifications: ServerNotification[];
};

type State = {
  scope: Scope | null;
  db: Db | null;
  versions: Record<string, number>;
  sync: SyncStatus;
  meta: ServerMeta | null;
  /** The signed-in customer's purchases (sales recorded with their account address). */
  purchases: Purchase[];
  /** The account (e-mail) the purchases were loaded for; another session on this device never sees them. */
  purchasesOf: string | null;
};

let state: State = { scope: null, db: null, versions: {}, sync: "idle", meta: null, purchases: [], purchasesOf: null };
const listeners = new Set<() => void>();
let loading: Promise<void> | null = null;
let loadingScope: Scope | null = null;
let queue: Promise<void> = Promise.resolve();
let pending = 0;
let lastLoad = 0;

const setState = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/* ------------------------------- Error events ------------------------------ */

const errorListeners = new Set<(message: string) => void>();

/** The admin panel shows these as toasts. */
export const onSyncError = (listener: (message: string) => void) => {
  errorListeners.add(listener);
  return () => {
    errorListeners.delete(listener);
  };
};

const reportError = (message: string) => errorListeners.forEach((listener) => listener(message));

/* --------------------------------- Loading -------------------------------- */

type Snapshot = {
  listings: Listing[];
  offers: Offer[];
  interests: Interest[];
  requests: PartRequest[];
  builds?: BuildRequest[];
  versions: Record<string, number>;
  offerSeq: number;
  meta?: ServerMeta;
};

/** Lets the customer's own private photos load: the server checks the offer key on each photo request. */
const withKey = (photos: Photo[] | undefined, key: string): Photo[] =>
  (photos ?? []).map((photo) => (photo.kind === "server" ? { ...photo, key } : photo));

export const keyedOffer = (offer: Offer, key: string): Offer => ({
  ...offer,
  photos: withKey(offer.photos, key),
  events: offer.events.map((event) => (event.photos ? { ...event, photos: withKey(event.photos, key) } : event)),
});

type CustomerRecords = {
  customer: (Account & { notify: boolean }) | null;
  offers: Offer[];
  requests: PartRequest[];
  /** The customer's view of an interest: no name, number or note. */
  interests: Array<Pick<Interest, "id" | "listingId" | "listingTitle" | "createdAt" | "visit" | "queued" | "bundle" | "bundleQuote">>;
  missingOffers: string[];
  missingRequests: string[];
  missingInterests: string[];
  builds: CustomerBuild[];
  missingBuilds: string[];
  purchases?: Purchase[];
};

/** The customer's view of a build request: no number; the proposal's listings as they are now. */
type CustomerBuild = Omit<BuildRequest, "phone" | "handled" | "proposal" | "proposalListings"> & {
  proposal?: { text: string; at: string; listings: BuildProposalListing[] };
};

type CustomerData = {
  offers: Offer[];
  requests: PartRequest[];
  interests: Interest[];
  builds: BuildRequest[];
  purchases: Purchase[];
  purchasesOf: string | null;
};

export const customerBuild = ({ proposal, ...view }: CustomerBuild): BuildRequest => ({
  phone: "",
  handled: false,
  ...view,
  ...(proposal
    ? { proposal: { text: proposal.text, at: proposal.at, listingIds: proposal.listings.map((item) => item.id) }, proposalListings: proposal.listings }
    : {}),
});

/** Fills the fields the customer's view leaves out, so screens can use the usual `Interest` shape. */
export const customerInterest = (view: CustomerRecords["interests"][number]): Interest => ({ name: "", phone: "", message: "", handled: false, ...view });

/**
 * The visitor's own offers and part requests: those this browser holds keys for and, when signed in, every
 * record of their account (from any device). Also keeps the local sign-in in step with the server session.
 */
const loadCustomerRecords = async (): Promise<CustomerData> => {
  const mine = readMyRecords();
  const offerKeys = mine.offers;
  const config = await loadServerConfig();
  const offers = Object.entries(offerKeys).map(([id, key]) => ({ id, key }));
  const requests = mine.requests.map(({ request, key }) => ({ id: request.id, key }));
  const interests = Object.entries(mine.interests).map(([id, key]) => ({ id, key }));
  const builds = Object.entries(mine.builds).map(([id, key]) => ({ id, key }));
  if (!offers.length && !requests.length && !interests.length && !builds.length && !(config.accounts && getSession())) {
    return { offers: [], requests: [], interests: [], builds: [], purchases: [], purchasesOf: null };
  }
  try {
    const result = await apiPost<CustomerRecords>("customer/records", { offers, requests, interests, builds });
    // Records removed on the server, or keys that no longer match, are dropped from this browser.
    if (result.missingOffers.length) forgetOffers(result.missingOffers);
    result.missingRequests.forEach(forgetRequest);
    if (result.missingInterests?.length) forgetInterests(result.missingInterests);
    if (result.missingBuilds?.length) forgetBuilds(result.missingBuilds);
    if (config.accounts) {
      // The server session decides: a changed name or number is picked up, an expired session signs out here too.
      const session = getSession();
      if (result.customer) {
        if (session?.email !== result.customer.email || session.name !== result.customer.name || session.phone !== result.customer.phone) signIn(result.customer);
      } else if (session) signOut();
    }
    return {
      offers: result.offers.map((offer) => keyedOffer(offer, offerKeys[offer.id] ?? "")),
      requests: result.requests,
      interests: (result.interests ?? []).map(customerInterest),
      builds: (result.builds ?? []).map(customerBuild),
      purchases: result.purchases ?? [],
      purchasesOf: result.customer?.email ?? null,
    };
  } catch {
    return { offers: [], requests: mine.requests.map((item) => item.request), interests: [], builds: [], purchases: [], purchasesOf: null };
  }
};

const loadScope = async (scope: Scope) => {
  if (scope === "admin") {
    const { meta, ...snapshot } = await apiGet<Snapshot>("admin/snapshot");
    return {
      db: { ...emptyDb(), ...snapshot, builds: snapshot.builds ?? [], version: 1 as const, stats: {} },
      versions: snapshot.versions,
      meta: meta ?? null,
      purchases: [],
      purchasesOf: null,
    };
  }
  const [{ listings }, { offers, requests, interests, builds, purchases, purchasesOf }] = await Promise.all([apiGet<{ listings: Listing[] }>("data/public"), loadCustomerRecords()]);
  return { db: { ...emptyDb(), listings, offers, requests, interests, builds }, versions: {}, meta: null, purchases, purchasesOf };
};

const load = (scope: Scope): Promise<void> => {
  if (loading && loadingScope === scope) return loading;
  loadingScope = scope;
  const run = loadScope(scope)
    .then(({ db, versions, meta, purchases, purchasesOf }) => {
      // A newer load for another scope (sign-in or sign-out) may have started meanwhile.
      if (loadingScope !== scope) return;
      lastLoad = Date.now();
      setState({ scope, db, versions, meta, purchases, purchasesOf, sync: pending ? state.sync : "idle" });
    })
    .catch((error) => {
      if (scope === "admin" && error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        // The session ended: fall back to what any visitor sees.
        leaveAdminDemo();
        return;
      }
      if (loadingScope === scope) setState({ scope, db: state.scope === scope && state.db ? state.db : emptyDb() });
      if (scope === "admin") reportError(errorText(error));
    })
    .finally(() => {
      if (loading === run) loading = null;
    });
  loading = run;
  return run;
};

/** Reloads from the server, unless admin changes are still being sent. */
export const refreshServerDb = async (force = false) => {
  if (pending > 0) return;
  if (!force) {
    if (!state.scope || Date.now() - lastLoad < 10_000) return;
    return load(state.scope);
  }
  // A load that started before the caller's change (say, a key just stored) would miss it: wait, then load again.
  if (loading) await loading;
  const scope = loadingScope ?? state.scope;
  if (scope) await load(scope);
};

export const isPanelPath = (pathname: string | null) => pathname === "/yonetim" || (pathname ?? "").startsWith("/yonetim/");

export const useServerDb = (): Db | null => {
  // The panel's data only on panel pages: on the site, a team member who is also signed in as a customer sees
  // their own Hesabım (purchases, offers), never everyone's.
  const admin = useAdminDemo();
  const pathname = usePathname();
  const scope: Scope = admin && isPanelPath(pathname) ? "admin" : "public";
  useEffect(() => {
    if (state.scope !== scope || !state.db) void load(scope);
  }, [scope]);
  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState === "visible") void refreshServerDb();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    const timer = scope === "admin" ? window.setInterval(onFocus, 30_000) : undefined;
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      if (timer) window.clearInterval(timer);
    };
  }, [scope]);
  const current = useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
  return current.scope === scope ? current.db : null;
};

export const getServerDb = () => state.db;

export const useSyncStatus = () =>
  useSyncExternalStore(
    subscribe,
    () => state.sync,
    () => "idle" as SyncStatus,
  );

/* -------------------------------- Customer -------------------------------- */

/** The purchases to show to the account signed in now: none unless they were loaded for that very account. */
export const purchasesFor = (loaded: Pick<State, "purchases" | "purchasesOf">, email: string | null): Purchase[] =>
  email !== null && loaded.purchasesOf === email ? loaded.purchases : [];

/** Hesabım: the signed-in customer's purchases; empty for visitors, admins and anyone else on this device. */
export const useServerPurchases = (email: string | null) =>
  purchasesFor(
    useSyncExternalStore(
      subscribe,
      () => state,
      () => state,
    ),
    email,
  );

/** Sign-out: the purchases leave this device's memory at once. */
export const clearServerPurchases = () => setState({ purchases: [], purchasesOf: null });

/** Applies a change the server already made to one purchase (delivery confirmed, a claim or a review sent). */
export const updateServerPurchase = (id: string, update: (purchase: Purchase) => Purchase) => {
  setState({ purchases: state.purchases.map((purchase) => (purchase.id === id ? update(purchase) : purchase)) });
};

/** Applies a change that the server already made (a customer's own offer or request) to what is on screen. */
export const updateServerDb = (update: (db: Db) => Db) => {
  // An admin's data comes from the snapshot; their next refresh picks up the change instead.
  if (state.db && state.scope === "public") setState({ db: update(state.db) });
};

/* ---------------------------------- Admin --------------------------------- */

type Kind = "listing" | "offer" | "interest" | "request" | "build-request";
type Change = { kind: Kind; id: string; op: "put" | "delete"; data?: unknown };

const collections: Array<[Kind, "listings" | "offers" | "interests" | "requests" | "builds"]> = [
  ["listing", "listings"],
  ["offer", "offers"],
  ["interest", "interests"],
  ["request", "requests"],
  ["build-request", "builds"],
];

/** Records added, changed or removed between two states. Unchanged records keep their object identity. */
export const diffDb = (before: Db, after: Db): Change[] => {
  const changes: Change[] = [];
  for (const [kind, key] of collections) {
    const previous = new Map<string, unknown>(before[key].map((item) => [item.id, item]));
    const seen = new Set<string>();
    for (const item of after[key]) {
      seen.add(item.id);
      if (previous.get(item.id) !== item) changes.push({ kind, id: item.id, op: "put", data: item });
    }
    for (const id of previous.keys()) if (!seen.has(id)) changes.push({ kind, id, op: "delete" });
  }
  return changes;
};

const send = async (changes: Change[]) => {
  const withBase = changes.map((change) => ({ ...change, base: state.versions[`${change.kind}:${change.id}`] ?? null }));
  const { versions } = await apiPost<{ versions: Record<string, number | null> }>("admin/sync", { changes: withBase });
  const next = { ...state.versions };
  for (const [key, version] of Object.entries(versions)) {
    if (version === null) delete next[key];
    else next[key] = version;
  }
  setState({ versions: next });
};

/** Admin write: applied on screen now, sent to the server in order. Returns the new state like the demo store. */
export const serverMutate = (update: (db: Db) => Db): Db => {
  if (state.scope !== "admin" || !state.db) throw new Error("Veriler henüz yüklenmedi. Birkaç saniye sonra tekrar dene.");
  const before = state.db;
  const after = update(before);
  const changes = diffDb(before, after);
  if (!changes.length) return after;
  pending += 1;
  setState({ db: after, sync: "saving" });
  queue = queue
    .then(() => send(changes))
    .then(
      () => {
        pending -= 1;
        if (!pending) setState({ sync: "idle" });
      },
      (error) => {
        pending -= 1;
        setState({ sync: "error" });
        reportError(`Kaydedilemedi: ${errorText(error)}`);
        // Drop what is on screen and show the server's version.
        if (!pending) void load("admin");
      },
    );
  return after;
};

/** Waits until every admin change so far has reached the server (or failed). */
export const flushServerDb = () => queue;

/** Whether the server has confirmed a record (it has a version from a snapshot or a sync). */
export const serverHas = (kind: Kind, id: string) => `${kind}:${id}` in state.versions;

/** Admin panel: SMS / e-mail setup and the latest send results. Null for visitors. */
export const useServerMeta = () =>
  useSyncExternalStore(
    subscribe,
    () => state.meta,
    () => null,
  );

/** After the panel switched SMS on or off. */
export const setServerSmsStatus = (smsStatus: SmsStatus) => {
  if (state.meta) setState({ meta: { ...state.meta, smsStatus, sms: smsStatus.configured && smsStatus.on } });
};

/** Replaces the latest send results (after the panel sent an SMS itself). */
export const setServerNotifications = (notifications: ServerNotification[]) => {
  if (state.meta) setState({ meta: { ...state.meta, notifications } });
};
