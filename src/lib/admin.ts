/**
 * Read-only views over the demo database for the admin panel: work queue, activity feed,
 * pipeline and inventory figures, and global search. Every figure is computed from the stored
 * records; nothing here is invented.
 */
import { fold } from "./domain";
import { categories, categoryLabel, formatPrice, listingStatusLabel, offerStatusLabel } from "./labels";
import type { Db, Listing, ListingCategory, OfferStatus } from "./types";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "az önce", "12 dk", "3 saat", "2 gün", "3 hafta" (no suffix, so callers can add "önce" / "gündür"). */
export const elapsed = (fromIso: string, now: number) => {
  const ms = Math.max(0, now - new Date(fromIso).getTime());
  if (ms < MINUTE) return "az önce";
  if (ms < HOUR) return `${Math.floor(ms / MINUTE)} dk`;
  if (ms < DAY) return `${Math.floor(ms / HOUR)} saat`;
  if (ms < 14 * DAY) return `${Math.floor(ms / DAY)} gün`;
  return `${Math.floor(ms / (7 * DAY))} hafta`;
};

export const timeAgo = (fromIso: string, now: number) => {
  const text = elapsed(fromIso, now);
  return text === "az önce" ? text : `${text} önce`;
};

/** True once something has waited at least a day: the queue marks these as late. */
export const isStale = (fromIso: string, now: number) => now - new Date(fromIso).getTime() >= DAY;

/** When an offer last changed hands to the team (sent, or the seller replied). */
export const waitingSince = (offer: Db["offers"][number]) => {
  const lastSellerEvent = [...offer.events]
    .reverse()
    .find((event) => event.kind === "olusturuldu" || event.kind === "kullanici-yaniti");
  return lastSellerEvent?.at ?? offer.createdAt;
};

export type QueueItem = {
  id: string;
  kind: "teklif" | "ilgi" | "talep";
  title: string;
  detail: string;
  since: string;
  href: string;
};

/** Everything waiting on the team, oldest first. */
export const workQueue = (db: Db): QueueItem[] =>
  [
    ...db.offers
      .filter((offer) => offer.status === "inceleniyor")
      .map((offer) => ({
        id: offer.id,
        kind: "teklif" as const,
        title: offer.fields.title,
        detail: offer.events.some((event) => event.kind === "kullanici-yaniti")
          ? `${offer.number} · satıcı yanıtladı`
          : `${offer.number} · yeni teklif`,
        since: waitingSince(offer),
        href: `/yonetim/teklif/?id=${offer.id}`,
      })),
    ...db.interests
      .filter((interest) => !interest.handled)
      .map((interest) => ({
        id: interest.id,
        kind: "ilgi" as const,
        title: interest.listingTitle,
        detail: `${interest.name} ilgileniyor`,
        since: interest.createdAt,
        href: "/yonetim/ilgi/",
      })),
    ...db.requests
      .filter((request) => !request.handled)
      .map((request) => ({
        id: request.id,
        kind: "talep" as const,
        title: request.part,
        detail: `${request.name} · ${categoryLabel[request.category]}`,
        since: request.createdAt,
        href: "/yonetim/talepler/",
      })),
  ].sort((a, b) => a.since.localeCompare(b.since));

export type ActivityItem = {
  id: string;
  at: string;
  text: string;
  detail: string;
  href: string;
};

/** Latest things that happened, newest first. Internal notes are included: the feed is admin-only. */
export const activityFeed = (db: Db, limit = 8): ActivityItem[] =>
  [
    ...db.offers.flatMap((offer) =>
      offer.events.map((event) => ({
        id: event.id,
        at: event.at,
        href: `/yonetim/teklif/?id=${offer.id}`,
        detail: `${offer.number} · ${offer.fields.title}`,
        text:
          event.kind === "olusturuldu"
            ? "Yeni teklif geldi"
            : event.kind === "kullanici-yaniti"
              ? "Satıcı yanıt verdi"
              : event.kind === "dahili-not"
                ? "Dahili not eklendi"
                : `Durum: ${event.status ? offerStatusLabel[event.status] : "güncellendi"}`,
      })),
    ),
    ...db.interests.map((interest) => ({
      id: interest.id,
      at: interest.createdAt,
      href: "/yonetim/ilgi/",
      text: "İlgi bildirimi",
      detail: `${interest.name} · ${interest.listingTitle}`,
    })),
    ...db.requests.map((request) => ({
      id: request.id,
      at: request.createdAt,
      href: "/yonetim/talepler/",
      text: "Parça talebi",
      detail: `${request.name} · ${request.part}`,
    })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);

export const pipeline = (db: Db): Record<OfferStatus, number> => {
  const counts: Record<OfferStatus, number> = {
    inceleniyor: 0,
    "bilgi-bekleniyor": 0,
    "teklif-verildi": 0,
    "kabul-edildi": 0,
    reddedildi: 0,
  };
  db.offers.forEach((offer) => (counts[offer.status] += 1));
  return counts;
};

export const inventory = (db: Db) => {
  const live = db.listings.filter((listing) => listing.status === "yayinda" || listing.status === "rezerve");
  return {
    live: live.length,
    liveValue: live.reduce((sum, listing) => sum + listing.price, 0),
    drafts: db.listings.filter((listing) => listing.status === "taslak").length,
    sold: db.listings.filter((listing) => listing.status === "satildi").length,
    withoutPhotos: db.listings.filter((listing) => listing.status !== "kaldirildi" && listing.photos.length === 0)
      .length,
  };
};

/** Listings that are physically in hand: published, reserved or still a draft. Sold and removed ones are not counted. */
export const inHand = (listing: Listing) =>
  listing.status === "yayinda" || listing.status === "rezerve" || listing.status === "taslak";

export type StockItem = {
  /** Same title within a category counts as the same part. */
  title: string;
  count: number;
  live: number;
  drafts: number;
  value: number;
  listingIds: string[];
};

export type CategoryStock = {
  category: ListingCategory;
  inHand: number;
  live: number;
  drafts: number;
  sold: number;
  removed: number;
  value: number;
  items: StockItem[];
};

/** Stock per category, computed from the listings. Categories keep their usual order. */
export const stockByCategory = (db: Db): CategoryStock[] =>
  categories.map((category) => {
    const listings = db.listings.filter((listing) => listing.category === category);
    const held = listings.filter(inHand);
    const items = new Map<string, StockItem>();
    for (const listing of held) {
      const key = fold(listing.title.trim().replace(/\s+/g, " "));
      const item = items.get(key) ?? { title: listing.title.trim(), count: 0, live: 0, drafts: 0, value: 0, listingIds: [] };
      item.count += 1;
      if (listing.status === "yayinda" || listing.status === "rezerve") item.live += 1;
      else item.drafts += 1;
      item.value += listing.price;
      item.listingIds.push(listing.id);
      items.set(key, item);
    }
    return {
      category,
      inHand: held.length,
      live: held.filter((listing) => listing.status === "yayinda" || listing.status === "rezerve").length,
      drafts: held.filter((listing) => listing.status === "taslak").length,
      sold: listings.filter((listing) => listing.status === "satildi").length,
      removed: listings.filter((listing) => listing.status === "kaldirildi").length,
      value: held.reduce((sum, listing) => sum + listing.price, 0),
      items: [...items.values()].sort((a, b) => b.count - a.count || a.title.localeCompare(b.title, "tr")),
    };
  });

export type SearchResult = {
  id: string;
  group: "Teklifler" | "İlanlar" | "İlgi Bildirimleri" | "Parça Talepleri";
  title: string;
  detail: string;
  href: string;
};

/** Search across every admin record. Phone numbers match by digits, everything else case-insensitively. */
export const adminSearch = (db: Db, query: string, perGroup = 5): SearchResult[] => {
  const text = fold(query.trim());
  if (text.length < 2) return [];
  const digits = query.replace(/\D/g, "").replace(/^0/, "");
  const phoneHit = (phone: string) => digits.length >= 3 && phone.includes(digits);
  const has = (...parts: string[]) => fold(parts.join(" ")).includes(text);

  const offers = db.offers
    .filter(
      (offer) =>
        phoneHit(offer.ownerPhone) || has(offer.number, offer.fields.title, offer.fields.cpu, offer.fields.gpu),
    )
    .slice(0, perGroup)
    .map((offer) => ({
      id: offer.id,
      group: "Teklifler" as const,
      title: offer.fields.title,
      detail: `${offer.number} · ${offerStatusLabel[offer.status]}`,
      href: `/yonetim/teklif/?id=${offer.id}`,
    }));
  const listings = db.listings
    .filter((listing) => has(listing.title, listing.summary, categoryLabel[listing.category]))
    .slice(0, perGroup)
    .map((listing) => ({
      id: listing.id,
      group: "İlanlar" as const,
      title: listing.title,
      detail: `${formatPrice(listing.price)} · ${listingStatusLabel[listing.status]}`,
      href: `/yonetim/ilan/?id=${listing.id}`,
    }));
  const interests = db.interests
    .filter((interest) => phoneHit(interest.phone) || has(interest.name, interest.listingTitle))
    .slice(0, perGroup)
    .map((interest) => ({
      id: interest.id,
      group: "İlgi Bildirimleri" as const,
      title: interest.name,
      detail: interest.listingTitle,
      href: "/yonetim/ilgi/",
    }));
  const requests = db.requests
    .filter((request) => phoneHit(request.phone) || has(request.name, request.part))
    .slice(0, perGroup)
    .map((request) => ({
      id: request.id,
      group: "Parça Talepleri" as const,
      title: request.part,
      detail: request.name,
      href: "/yonetim/talepler/",
    }));
  return [...offers, ...listings, ...interests, ...requests];
};

/** Previous / next record in a list, for paging through offers one by one. */
export const neighbors = <T extends { id: string }>(items: T[], id: string) => {
  const index = items.findIndex((item) => item.id === id);
  return {
    previous: index > 0 ? items[index - 1] : undefined,
    next: index >= 0 ? items[index + 1] : undefined,
    index,
    total: items.length,
  };
};
