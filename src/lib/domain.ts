import { attributeSearchText, fieldsFor } from "./attributes";
import type { AttributeFilter, AttributeFilters } from "./listing-filters";
import { categoryLabel } from "./labels";
import { hasReport } from "./inspection";
import type {
  BundleItem,
  Db,
  Interest,
  Listing,
  ListingCategory,
  ListingCondition,
  ListingStatus,
  Offer,
  OfferEvent,
  OfferTrade,
  TradeListing,
  OfferFields,
  OfferStatus,
  ListingStats,
  PartRequest,
  Photo,
  BuildRequest,
  BuildProposalListing,
  BuildPart,
  BuildUsage,
} from "./types";
import type { VisitTime } from "./visits";

export const emptyDb = (): Db => ({
  version: 1,
  offerSeq: 0,
  listings: [],
  offers: [],
  interests: [],
  requests: [],
  builds: [],
  stats: {},
});

/** Fills in collections added after a visitor's data was first saved, so older demo data keeps loading. */
/** Sample photos used to be flat SVGs under /demo/; they are now category renders. */
/** Sample photos of older demo versions (flat drawings, then category renders) are no longer shown. */
const isRetiredSamplePhoto = (photo: Photo) =>
  photo.kind === "url" && (photo.src.startsWith("/demo/") || photo.src.startsWith("/kategoriler/"));

const upgradePhotos = (listing: Listing): Listing => {
  if (!listing.isSample || !listing.photos?.some(isRetiredSamplePhoto)) return listing;
  return { ...listing, photos: listing.photos.filter((photo) => !isRetiredSamplePhoto(photo)) };
};

export const upgradeDb = (db: Db): Db => ({
  ...db,
  listings: db.listings.map(upgradePhotos),
  requests: Array.isArray(db.requests) ? db.requests : [],
  builds: Array.isArray(db.builds) ? db.builds : [],
  stats: db.stats && typeof db.stats === "object" ? db.stats : {},
});

export const newId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/**
 * Lower case for matching. Turkish rules ("İ" → "i"), then dotless "ı" counts as "i": brand and model names are
 * often Latin, and "INTEL" lower-cased the Turkish way is "ıntel", which would not match "intel".
 */
export const fold = (text: string) => text.toLocaleLowerCase("tr").replace(/ı/g, "i");

/* ---------------------------------- Offers --------------------------------- */

type CreateOfferInput = {
  id: string;
  ownerPhone: string;
  fields: OfferFields;
  photos: Photo[];
  now: string;
  isSample?: boolean;
  trade?: OfferTrade;
};

export const createOffer = (db: Db, input: CreateOfferInput) => {
  const seq = db.offerSeq + 1;
  const year = new Date(input.now).getFullYear();
  const offer: Offer = {
    id: input.id,
    number: `KZ-${year}-${String(seq).padStart(4, "0")}`,
    ownerPhone: input.ownerPhone,
    createdAt: input.now,
    updatedAt: input.now,
    status: "inceleniyor",
    fields: input.fields,
    photos: input.photos,
    quotedPrice: null,
    events: [{ id: `${input.id}_e0`, at: input.now, kind: "olusturuldu", status: "inceleniyor" }],
    isSample: input.isSample ?? false,
    ...(input.trade ? { trade: input.trade } : {}),
  };
  return { db: { ...db, offerSeq: seq, offers: [offer, ...db.offers] }, offer };
};

/* --------------------------------- Trades --------------------------------- */

/** Listing price − our price offer: positive means the seller pays the rest. No offer yet → no difference. */
export const tradeDifference = (listingPrice: number, quotedPrice: number | null): number | null =>
  quotedPrice === null ? null : listingPrice - quotedPrice;

/** What to show about a trade: the live listing where there is one, and a difference only while it is on sale. */
export const tradeInfo = (trade: OfferTrade, live: TradeListing | null, quotedPrice: number | null) => {
  const available = live?.status === "yayinda" || live?.status === "rezerve";
  const price = available && live?.price != null ? live.price : trade.listingPrice;
  return {
    title: live?.title || trade.listingTitle,
    price,
    available,
    difference: available ? tradeDifference(price, quotedPrice) : null,
  };
};

/** The demo build has no server: it reads the exchange listing from its own data. */
export const liveTradeListing = (db: Db, trade: OfferTrade): TradeListing | null => {
  const listing = db.listings.find((item) => item.id === trade.listingId);
  if (!listing) return null;
  const onSale = listing.status === "yayinda" || listing.status === "rezerve";
  return { title: listing.title, price: onSale ? listing.price : null, status: listing.status };
};

const updateOffer = (db: Db, offerId: string, update: (offer: Offer) => Offer): Db => {
  if (!db.offers.some((offer) => offer.id === offerId)) throw new Error("Teklif bulunamadı.");
  return { ...db, offers: db.offers.map((offer) => (offer.id === offerId ? update(offer) : offer)) };
};

const appendEvent = (offer: Offer, event: Omit<OfferEvent, "id">): Offer => ({
  ...offer,
  updatedAt: event.at,
  events: [...offer.events, { ...event, id: `${offer.id}_e${offer.events.length}` }],
});

type StatusChange = {
  status: OfferStatus;
  message: string;
  note?: string;
  quotedPrice?: number | null;
  now: string;
};

/** Statuses that carry our price: an agreed deal or a price offer waiting for the seller. */
const pricedStatus = (status: OfferStatus) => status === "kabul-edildi" || status === "teklif-verildi";

export const changeOfferStatus = (db: Db, offerId: string, change: StatusChange): Db => {
  if (change.status === "bilgi-bekleniyor" && change.message.trim() === "") {
    throw new Error("Bilgi isterken satıcıya ne gerektiğini yaz.");
  }
  if (change.status === "teklif-verildi" && !(change.quotedPrice && change.quotedPrice > 0)) {
    throw new Error("Fiyat teklifi için tutar yaz.");
  }
  return updateOffer(db, offerId, (offer) =>
    appendEvent(
      {
        ...offer,
        status: change.status,
        quotedPrice: pricedStatus(change.status) ? (change.quotedPrice ?? null) : offer.quotedPrice,
      },
      {
        at: change.now,
        kind: "durum",
        status: change.status,
        price: pricedStatus(change.status) ? (change.quotedPrice ?? undefined) : undefined,
        message: change.message.trim() || undefined,
        note: change.note?.trim() || undefined,
      },
    ),
  );
};

export const addInternalNote = (db: Db, offerId: string, note: string, now: string): Db => {
  if (note.trim() === "") throw new Error("Not boş olamaz.");
  return updateOffer(db, offerId, (offer) => appendEvent(offer, { at: now, kind: "dahili-not", note: note.trim() }));
};

export const addSellerReply = (
  db: Db,
  offerId: string,
  ownerPhone: string,
  message: string,
  photos: Photo[],
  now: string,
): Db =>
  updateOffer(db, offerId, (offer) => {
    if (offer.ownerPhone !== ownerPhone) throw new Error("Bu teklif sana ait değil.");
    if (offer.status !== "bilgi-bekleniyor") throw new Error("Bu teklif için şu an bilgi beklenmiyor.");
    if (message.trim() === "" && photos.length === 0) throw new Error("Bir mesaj yaz ya da fotoğraf ekle.");
    return appendEvent(
      { ...offer, status: "inceleniyor", photos: [...offer.photos, ...photos] },
      { at: now, kind: "kullanici-yaniti", status: "inceleniyor", message: message.trim() || undefined, photos },
    );
  });

/** The seller answers our price offer: accepting agrees the deal, declining closes the offer. */
export const decidePriceOffer = (
  db: Db,
  offerId: string,
  ownerPhone: string,
  accept: boolean,
  message: string,
  now: string,
): Db =>
  updateOffer(db, offerId, (offer) => {
    if (offer.ownerPhone !== ownerPhone) throw new Error("Bu teklif sana ait değil.");
    if (offer.status !== "teklif-verildi") throw new Error("Bu teklif için bekleyen bir fiyat teklifi yok.");
    const status: OfferStatus = accept ? "kabul-edildi" : "reddedildi";
    return appendEvent({ ...offer, status }, { at: now, kind: "satici-karari", status, message: message.trim() || undefined });
  });

/** Events the seller may see: no internal notes, no note text on status events. */
export const sellerTimeline = (offer: Offer): OfferEvent[] =>
  offer.events
    .filter((event) => event.kind !== "dahili-not")
    .map(({ note: _note, ...event }) => event);

export const offersOf = (db: Db, phone: string) =>
  db.offers
    .filter((offer) => offer.ownerPhone === phone)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export type OfferQuery = {
  q: string;
  status: OfferStatus | "";
  from: string;
  to: string;
  sort: "yeni" | "eski" | "fiyat-azalan";
};

const offerSearchText = (offer: Offer) => {
  const { fields } = offer;
  return fold(
    [offer.number, fields.title, fields.cpu, fields.gpu, fields.ram, fields.storage, fields.motherboard, fields.psu, fields.caseAndOther].join(" "),
  );
};

const priceOf = (offer: Offer) => Number(offer.fields.expectedPrice.replace(/\D/g, "")) || 0;

export const queryOffers = (offers: Offer[], query: OfferQuery) => {
  const text = fold(query.q.trim());
  const digits = query.q.replace(/\D/g, "").replace(/^0/, "");
  return offers
    .filter((offer) => {
      if (query.status && offer.status !== query.status) return false;
      const day = offer.createdAt.slice(0, 10);
      if (query.from && day < query.from) return false;
      if (query.to && day > query.to) return false;
      if (!text) return true;
      const phoneMatch = digits.length >= 3 && offer.ownerPhone.includes(digits);
      return phoneMatch || offerSearchText(offer).includes(text);
    })
    .sort((a, b) => {
      if (query.sort === "eski") return a.createdAt.localeCompare(b.createdAt);
      if (query.sort === "fiyat-azalan") return priceOf(b) - priceOf(a);
      return b.createdAt.localeCompare(a.createdAt);
    });
};

/* --------------------------------- Listings -------------------------------- */

export type ListingInput = Pick<
  Listing,
  "title" | "category" | "condition" | "price" | "summary" | "description" | "specs" | "photos" | "status" | "featured"
> &
  Partial<Pick<Listing, "brand" | "hasBox" | "hasInvoice" | "warranty" | "attributes" | "inspection" | "kzWarrantyDays">>;

/* ------------------------------- Price history ------------------------------ */

export const PRICE_DROP_DAYS = 14;

/**
 * The price history after a save: a lower price remembers the one before it, a higher one forgets it, an unchanged
 * one keeps what was there. Whatever previous price the edited copy carries is ignored, so it cannot be made up.
 */
export const applyPriceChange = (before: Listing | null, after: Listing, now: string): Listing => {
  const { previousPrice: _sentPrice, priceDroppedAt: _sentDate, ...rest } = after;
  if (before && after.price < before.price) return { ...rest, previousPrice: before.price, priceDroppedAt: now };
  if (!before || after.price > before.price || before.previousPrice === undefined || !before.priceDroppedAt) return rest;
  return { ...rest, previousPrice: before.previousPrice, priceDroppedAt: before.priceDroppedAt };
};

/** "Fiyatı düştü" for two weeks after a real drop; never on a sold listing. */
export const priceDrop = (listing: Listing, now: Date): { from: number; to: number } | null => {
  if (listing.status === "satildi" || listing.previousPrice === undefined || !listing.priceDroppedAt) return null;
  if (listing.previousPrice <= listing.price) return null;
  const age = now.getTime() - new Date(listing.priceDroppedAt).getTime();
  if (!(age >= 0 && age <= PRICE_DROP_DAYS * 86_400_000)) return null;
  return { from: listing.previousPrice, to: listing.price };
};

export const saveListing = (db: Db, args: { id: string; input: ListingInput; now: string; isSample?: boolean }) => {
  const existing = db.listings.find((listing) => listing.id === args.id);
  const saved: Listing = {
    ...args.input,
    id: args.id,
    isSample: existing?.isSample ?? args.isSample ?? false,
    createdAt: existing?.createdAt ?? args.now,
    updatedAt: args.now,
    soldAt: args.input.status === "satildi" ? (existing?.soldAt ?? args.now) : null,
  };
  const listing = applyPriceChange(existing ?? null, saved, args.now);
  const listings = existing
    ? db.listings.map((item) => (item.id === args.id ? listing : item))
    : [listing, ...db.listings];
  return { db: { ...db, listings }, listing };
};

export const setListingStatus = (db: Db, id: string, status: ListingStatus, now: string): Db => {
  const existing = db.listings.find((listing) => listing.id === id);
  if (!existing) throw new Error("İlan bulunamadı.");
  return saveListing(db, { id, input: { ...existing, status }, now }).db;
};

export const deleteListing = (db: Db, id: string): Db => {
  const { [id]: _removed, ...stats } = db.stats;
  return { ...db, listings: db.listings.filter((listing) => listing.id !== id), stats };
};

/* ---------------------------------- Stats ---------------------------------- */

const noStats: ListingStats = { views: 0, favorites: 0 };

export const statsOf = (db: Db, listingId: string): ListingStats => db.stats[listingId] ?? noStats;

const bumpStats = (db: Db, listingId: string, change: Partial<ListingStats>): Db => {
  if (!db.listings.some((listing) => listing.id === listingId)) return db;
  const current = statsOf(db, listingId);
  return {
    ...db,
    stats: {
      ...db.stats,
      [listingId]: {
        views: Math.max(0, current.views + (change.views ?? 0)),
        favorites: Math.max(0, current.favorites + (change.favorites ?? 0)),
      },
    },
  };
};

export const recordListingView = (db: Db, listingId: string): Db => bumpStats(db, listingId, { views: 1 });

export const recordFavorite = (db: Db, listingId: string, added: boolean): Db =>
  bumpStats(db, listingId, { favorites: added ? 1 : -1 });

export const isPublic = (listing: Listing) =>
  listing.status === "yayinda" || listing.status === "rezerve" || listing.status === "satildi";

export type ListingSort = "yeni" | "fiyat-artan" | "fiyat-azalan" | "eski";

/** Yes/no details a listing may carry. */
export type ListingExtra = "raporlu" | "kutulu" | "faturali" | "garantili";

export const listingExtras: ListingExtra[] = ["raporlu", "kutulu", "faturali", "garantili"];

const extraTest: Record<ListingExtra, (listing: Listing) => boolean> = {
  raporlu: hasReport,
  kutulu: (listing) => listing.hasBox === true,
  faturali: (listing) => listing.hasInvoice === true,
  garantili: (listing) => listing.warranty === true,
};

const hasExtra = (listing: Listing, extra: ListingExtra) => extraTest[extra](listing);

export type ListingQuery = {
  q: string;
  /** Empty: every category. */
  categories: ListingCategory[];
  conditions: ListingCondition[];
  /** Brand keys (folded); empty: every brand. */
  brands: string[];
  /** Every one of these must hold. */
  extras: ListingExtra[];
  minPrice: number | null;
  maxPrice: number | null;
  /** Hide reserved listings. */
  availableOnly: boolean;
  includeSold: boolean;
  sort: ListingSort;
  /** Category detail filters, keyed by field; only fields of the chosen categories. */
  attributes: AttributeFilters;
};

export const emptyListingQuery: ListingQuery = {
  q: "",
  categories: [],
  conditions: [],
  brands: [],
  extras: [],
  minPrice: null,
  maxPrice: null,
  availableOnly: false,
  includeSold: false,
  sort: "yeni",
  attributes: {},
};

/** Brands compare without case ("asus" = "ASUS"); spaces are tidied. */
export const brandKey = (brand: string | undefined) => fold((brand ?? "").trim().replace(/\s+/g, " "));

const listingSearchText = (listing: Listing) =>
  fold(
    [
      listing.title,
      listing.summary,
      listing.brand ?? "",
      categoryLabel[listing.category],
      ...listing.specs.map((spec) => spec.value),
      attributeSearchText(listing),
    ].join(" "),
  );

type Facet = "category" | "condition" | "brand" | "extras";
type Skip = Facet | { attribute: string };

const attributeMatches = (listing: Listing, key: string, filter: AttributeFilter) => {
  const value = listing.attributes?.[key];
  if (filter.kind === "boolean") return value === true;
  if (filter.kind === "select") return typeof value === "string" && filter.values.includes(value);
  return typeof value === "number" && (filter.min === null || value >= filter.min) && (filter.max === null || value <= filter.max);
};

/** Every filter except `skip`, so a facet can count what choosing one of its options would give. */
const matches = (listing: Listing, query: ListingQuery, words: string[], skip?: Skip) => {
  if (listing.status === "satildi" ? !query.includeSold : listing.status !== "yayinda" && listing.status !== "rezerve") return false;
  if (query.availableOnly && listing.status === "rezerve") return false;
  if (skip !== "category" && query.categories.length > 0 && !query.categories.includes(listing.category)) return false;
  if (skip !== "condition" && query.conditions.length > 0 && !query.conditions.includes(listing.condition)) return false;
  if (skip !== "brand" && query.brands.length > 0 && !query.brands.includes(brandKey(listing.brand))) return false;
  if (skip !== "extras" && !query.extras.every((extra) => hasExtra(listing, extra))) return false;
  if (query.minPrice !== null && listing.price < query.minPrice) return false;
  if (query.maxPrice !== null && listing.price > query.maxPrice) return false;
  for (const [key, filter] of Object.entries(query.attributes)) {
    if (typeof skip === "object" && skip.attribute === key) continue;
    if (!attributeMatches(listing, key, filter)) return false;
  }
  if (words.length === 0) return true;
  const text = listingSearchText(listing);
  return words.every((word) => text.includes(word));
};

const searchWords = (q: string) => fold(q).split(/\s+/).filter(Boolean);

export const queryListings = (listings: Listing[], query: ListingQuery) => {
  const words = searchWords(query.q);
  return listings
    .filter((listing) => matches(listing, query, words))
    .sort((a, b) => {
      // Available first, then reserved, then sold.
      const rank = (listing: Listing) => (listing.status === "satildi" ? 2 : listing.status === "rezerve" ? 1 : 0);
      const soldOrder = rank(a) - rank(b);
      if (soldOrder !== 0) return soldOrder;
      if (query.sort === "fiyat-artan") return a.price - b.price || b.createdAt.localeCompare(a.createdAt);
      if (query.sort === "fiyat-azalan") return b.price - a.price || b.createdAt.localeCompare(a.createdAt);
      if (query.sort === "eski") return a.createdAt.localeCompare(b.createdAt);
      return b.createdAt.localeCompare(a.createdAt);
    });
};

export type ListingFacets = {
  categories: Partial<Record<ListingCategory, number>>;
  conditions: Partial<Record<ListingCondition, number>>;
  /** Brands of the matching listings, most listings first; `label` is the most used spelling. */
  brands: Array<{ key: string; label: string; count: number }>;
  extras: Record<ListingExtra, number>;
  /** Per detail field of the chosen categories, counted with every filter but that field's own. */
  attributes: Record<string, AttributeFacet>;
  /** Listings that match everything but lack a value for one of the chosen detail filters. */
  missing: number;
  /** Lowest and highest price among the matches, ignoring the price filter. */
  price: { min: number; max: number } | null;
};

/** How many listings each option of each filter would show, given the other filters. */
export type AttributeFacet = { options?: Record<string, number>; range?: { min: number; max: number } | null; yes?: number };

const attributeFacets = (listings: Listing[], query: ListingQuery, words: string[]) => {
  const result: Record<string, AttributeFacet> = {};
  for (const field of fieldsFor(query.categories)) {
    if (field.type === "text") continue;
    const pool = listings.filter((listing) => matches(listing, query, words, { attribute: field.key }));
    const values = pool.map((listing) => listing.attributes?.[field.key]);
    if (field.type === "select") {
      const options: Record<string, number> = {};
      for (const value of values) if (typeof value === "string") options[value] = (options[value] ?? 0) + 1;
      result[field.key] = { options };
    } else if (field.type === "number") {
      const numbers = values.filter((value): value is number => typeof value === "number");
      result[field.key] = { range: numbers.length > 0 ? { min: Math.min(...numbers), max: Math.max(...numbers) } : null };
    } else {
      result[field.key] = { yes: values.filter((value) => value === true).length };
    }
  }
  return result;
};

export const listingFacets = (listings: Listing[], query: ListingQuery): ListingFacets => {
  const words = searchWords(query.q);
  const categories: ListingFacets["categories"] = {};
  const conditions: ListingFacets["conditions"] = {};
  const brands = new Map<string, { count: number; spellings: Map<string, number> }>();
  const extras: Record<ListingExtra, number> = { raporlu: 0, kutulu: 0, faturali: 0, garantili: 0 };
  const unpriced = { ...query, minPrice: null, maxPrice: null };
  let min = Infinity;
  let max = -Infinity;
  for (const listing of listings) {
    if (matches(listing, query, words, "category")) categories[listing.category] = (categories[listing.category] ?? 0) + 1;
    if (matches(listing, query, words, "condition")) conditions[listing.condition] = (conditions[listing.condition] ?? 0) + 1;
    const key = brandKey(listing.brand);
    if (key && matches(listing, query, words, "brand")) {
      const entry = brands.get(key) ?? { count: 0, spellings: new Map<string, number>() };
      entry.count += 1;
      const spelling = (listing.brand ?? "").trim().replace(/\s+/g, " ");
      entry.spellings.set(spelling, (entry.spellings.get(spelling) ?? 0) + 1);
      brands.set(key, entry);
    }
    if (matches(listing, query, words, "extras")) {
      for (const extra of listingExtras) if (hasExtra(listing, extra)) extras[extra] += 1;
    }
    if (matches(listing, unpriced, words)) {
      min = Math.min(min, listing.price);
      max = Math.max(max, listing.price);
    }
  }
  const active = Object.keys(query.attributes);
  const withoutDetails = { ...query, attributes: {} };
  const missing = active.length === 0
    ? 0
    : listings.filter((listing) => matches(listing, withoutDetails, words) && active.some((key) => listing.attributes?.[key] === undefined)).length;
  // A chosen brand stays listed even when nothing matches any more, so it can be unticked.
  for (const key of query.brands) if (!brands.has(key)) brands.set(key, { count: 0, spellings: new Map([[key, 1]]) });
  return {
    categories,
    conditions,
    brands: [...brands]
      .map(([key, entry]) => ({
        key,
        label: [...entry.spellings].sort((a, b) => b[1] - a[1])[0]?.[0] ?? key,
        count: entry.count,
      }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "tr")),
    extras,
    attributes: attributeFacets(listings, query, words),
    missing,
    price: Number.isFinite(min) ? { min, max } : null,
  };
};

/* -------------------------------- Interests -------------------------------- */

type InterestInput = { id: string; listingId: string; name: string; phone: string; message: string; now: string };

export const addInterest = (db: Db, input: InterestInput): Db => {
  const listing = db.listings.find((item) => item.id === input.listingId);
  if (!listing) throw new Error("İlan bulunamadı.");
  const interest: Interest = {
    id: input.id,
    listingId: input.listingId,
    listingTitle: listing.title,
    name: input.name.trim(),
    phone: input.phone,
    message: input.message.trim(),
    createdAt: input.now,
    handled: false,
  };
  return { ...db, interests: [interest, ...db.interests] };
};

/* ------------------------- "Birlikte almak istiyorum" ------------------------ */

export const BUNDLE_MIN = 2;
export const BUNDLE_MAX = 5;

export const bundleTotal = (items: BundleItem[]) => items.reduce((sum, item) => sum + item.price, 0);

/** "RTX 3060 + Ryzen 5 5600 + 1 ilan daha": the same short title the server writes. */
export const bundleTitle = (items: Array<{ title: string }>) => {
  const cut = (text: string) => (text.length > 40 ? `${text.slice(0, 39)}…` : text);
  const more = items.length - 2;
  return `${cut(items[0]?.title ?? "")} + ${cut(items[1]?.title ?? "")}${more > 0 ? ` + ${more} ilan daha` : ""}`;
};

type BundleInput = Omit<InterestInput, "listingId"> & { listingIds: string[] };

/**
 * One interest for several listings, so the admin can quote a package price. Not a cart: nothing is reserved or
 * paid. Every listing must be public and on sale (the server checks the same).
 */
export const addBundleInterest = (db: Db, input: BundleInput): Db => {
  const ids = [...new Set(input.listingIds)];
  if (ids.length < BUNDLE_MIN || ids.length > BUNDLE_MAX) throw new Error(`Birlikte almak için ${BUNDLE_MIN} ile ${BUNDLE_MAX} arasında ilan seç.`);
  const bundle = ids.map((id): BundleItem => {
    const listing = db.listings.find((item) => item.id === id);
    if (!listing || !isPublic(listing)) throw new Error("Seçtiğin ilanlardan biri artık yayında değil. Listeni güncelleyip tekrar dene.");
    if (listing.status !== "yayinda") throw new Error(`"${listing.title}" artık satışta değil. Listenden çıkarıp tekrar dene.`);
    return { listingId: listing.id, title: listing.title, price: listing.price };
  });
  const interest: Interest = {
    id: input.id,
    listingId: bundle[0]?.listingId ?? "",
    listingTitle: bundleTitle(bundle),
    name: input.name.trim(),
    phone: input.phone,
    message: input.message.trim(),
    createdAt: input.now,
    handled: false,
    bundle,
  };
  return { ...db, interests: [interest, ...db.interests] };
};

/** The admin's package price for a bundle interest; null takes it back. */
export const setBundleQuote = (db: Db, id: string, quote: { price: number; note: string } | null, now: string): Db => {
  const target = db.interests.find((interest) => interest.id === id);
  if (!target?.bundle) throw new Error("Bu bildirim birlikte alım isteği değil.");
  if (quote !== null && (!Number.isInteger(quote.price) || quote.price < 1 || quote.price > 100_000_000)) throw new Error("Paket fiyatını rakamla yaz.");
  return {
    ...db,
    interests: db.interests.map((interest) => {
      if (interest.id !== id) return interest;
      if (quote === null) {
        const { bundleQuote: _removed, ...rest } = interest;
        return rest;
      }
      return { ...interest, bundleQuote: { price: quote.price, note: quote.note.trim(), at: now } };
    }),
  };
};

export const setInterestHandled = (db: Db, id: string, handled: boolean): Db => ({
  ...db,
  interests: db.interests.map((interest) => (interest.id === id ? { ...interest, handled } : interest)),
});

const setVisit = (db: Db, id: string, status: "onerildi" | "onaylandi", time: VisitTime, now: string): Db => ({
  ...db,
  interests: db.interests.map((interest) =>
    interest.id === id ? { ...interest, visit: { options: interest.visit?.options ?? [], status, time, changedAt: now } } : interest,
  ),
});

/** The admin confirms one of the visitor's times (or any time agreed on the phone). */
export const confirmVisit = (db: Db, interestId: string, time: VisitTime, now: string): Db => setVisit(db, interestId, "onaylandi", time, now);

/** The admin suggests a time; works for interests that picked none, too. */
export const proposeVisit = (db: Db, interestId: string, time: VisitTime, now: string): Db => setVisit(db, interestId, "onerildi", time, now);

/** A phone number's own interests, newest first (demo build: the signed-in visitor's). */
export const interestsOf = (db: Db, phone: string): Interest[] =>
  db.interests.filter((interest) => interest.phone === phone).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/* ----------------------------- Build requests ------------------------------ */

export const BUILD_MIN_BUDGET = 1000;
export const BUILD_MAX_BUDGET = 10_000_000;
export const BUILD_PROPOSAL_MAX = 2000;
export const BUILD_PROPOSAL_LISTINGS = 6;

type BuildRequestInput = {
  id: string;
  budget: number;
  usage: BuildUsage;
  apps: string;
  includeMonitor: boolean;
  includePeripherals: boolean;
  note: string;
  name: string;
  phone: string;
  parts?: BuildPart[];
  wizard?: string;
  now: string;
};

export const addBuildRequest = (db: Db, input: BuildRequestInput): Db => {
  const { now, ...rest } = input;
  const build: BuildRequest = { ...rest, apps: rest.apps.trim(), note: rest.note.trim(), name: rest.name.trim(), createdAt: now, handled: false };
  return { ...db, builds: [build, ...db.builds] };
};

/** Writes (or rewrites) the admin's proposal; sending again updates the text and the time. */
export const setBuildProposal = (db: Db, id: string, proposal: { text: string; listingIds: string[] }, now: string): Db => ({
  ...db,
  builds: db.builds.map((build) =>
    build.id === id
      ? {
          ...build,
          proposal: {
            text: proposal.text.trim().slice(0, BUILD_PROPOSAL_MAX),
            listingIds: [...new Set(proposal.listingIds)].slice(0, BUILD_PROPOSAL_LISTINGS),
            at: now,
          },
        }
      : build,
  ),
});

export const setBuildHandled = (db: Db, id: string, handled: boolean): Db => ({
  ...db,
  builds: db.builds.map((build) => (build.id === id ? { ...build, handled } : build)),
});

export const deleteBuildRequest = (db: Db, id: string): Db => ({
  ...db,
  builds: db.builds.filter((build) => build.id !== id),
});

/** A phone number's own build requests, newest first (demo build: the signed-in visitor's). */
export const buildsOf = (db: Db, phone: string): BuildRequest[] =>
  db.builds.filter((build) => build.phone === phone).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/** The proposal's listings as they are now: from the server's view, or (demo) from this browser's listings. */
export const proposalListings = (db: Db, build: BuildRequest): BuildProposalListing[] => {
  if (build.proposalListings) return build.proposalListings;
  return (build.proposal?.listingIds ?? []).flatMap((id) => {
    const listing = db.listings.find((item) => item.id === id);
    if (!listing || !["yayinda", "rezerve", "satildi"].includes(listing.status)) return [];
    return [{ id: listing.id, title: listing.title, price: listing.price, status: listing.status, category: listing.category, attributes: listing.attributes }];
  });
};

/* ------------------------------ Part requests ------------------------------ */

type PartRequestInput = Omit<PartRequest, "createdAt" | "handled"> & { now: string };

export const addPartRequest = (db: Db, input: PartRequestInput): Db => {
  const { now, ...rest } = input;
  const request: PartRequest = {
    ...rest,
    part: rest.part.trim(),
    note: rest.note.trim(),
    name: rest.name.trim(),
    createdAt: now,
    handled: false,
  };
  return { ...db, requests: [request, ...db.requests] };
};

export const setPartRequestHandled = (db: Db, id: string, handled: boolean): Db => ({
  ...db,
  requests: db.requests.map((request) => (request.id === id ? { ...request, handled } : request)),
});

export const deletePartRequest = (db: Db, id: string): Db => ({
  ...db,
  requests: db.requests.filter((request) => request.id !== id),
});

export const partRequestsOf = (db: Db, phone: string) => db.requests.filter((request) => request.phone === phone);

/** Public listings that look like a match for a request: same category, within budget, sharing a search word. */
/** A published listing fits a part request: same category, within budget, sharing a word of 3+ letters. */
export const listingFitsRequest = (listing: Listing, request: PartRequest) => {
  if (listing.status !== "yayinda") return false;
  if (listing.category !== request.category) return false;
  if (request.maxBudget !== null && listing.price > request.maxBudget) return false;
  const words = fold(request.part)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 3);
  const haystack = fold([listing.title, listing.summary, ...listing.specs.map((spec) => spec.value)].join(" "));
  return words.length === 0 || words.some((word) => haystack.includes(word));
};

export const matchingListings = (db: Db, request: PartRequest) =>
  db.listings.filter((listing) => listingFitsRequest(listing, request));

/** Open part requests a listing would answer, newest first (for the listing editor). */
export const matchingRequests = (db: Db, listing: Listing) =>
  db.requests
    .filter((request) => !request.handled && listingFitsRequest(listing, request))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/** Copies a listing as a new draft without photos (stored photo files belong to one listing), never featured. */
export const duplicateListing = (db: Db, id: string, newListingId: string, now: string) => {
  const source = db.listings.find((listing) => listing.id === id);
  if (!source) throw new Error("İlan bulunamadı.");
  return saveListing(db, {
    id: newListingId,
    now,
    isSample: false,
    input: { ...source, title: `${source.title} (kopya)`, status: "taslak", featured: false, photos: [] },
  });
};
