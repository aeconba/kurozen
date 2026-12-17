import { describe, expect, it } from "vitest";
import {
  addInterest,
  addBundleInterest,
  setBundleQuote,
  bundleTotal,
  BUNDLE_MAX,
  addBuildRequest,
  deleteBuildRequest,
  setBuildProposal,
  setBuildHandled,
  buildsOf,
  tradeDifference,
  tradeInfo,
  confirmVisit,
  proposeVisit,
  interestsOf,
  addPartRequest,
  deletePartRequest,
  matchingListings,
  matchingRequests,
  decidePriceOffer,
  partRequestsOf,
  setPartRequestHandled,
  upgradeDb,
  deleteListing,
  recordFavorite,
  recordListingView,
  statsOf,
  addInternalNote,
  addSellerReply,
  changeOfferStatus,
  createOffer,
  emptyDb,
  offersOf,
  queryListings,
  queryOffers,
  saveListing,
  sellerTimeline,
  setListingStatus,
  emptyListingQuery,
  listingFacets,
  type ListingInput,
  applyPriceChange,
  priceDrop,
  PRICE_DROP_DAYS,
} from "./domain";
import { seedDb } from "./seed";
import { emptyOfferFields } from "./validation";
import type { Db, Listing } from "./types";
import type { ListingQuery } from "./domain";

const fields = { ...emptyOfferFields(), title: "Oyun PC", cpu: "Ryzen 5 5600", gpu: "RTX 3060", ram: "16 GB", storage: "1 TB", usage: "Az", expectedPrice: "20.000" };

const withOffer = () => createOffer(emptyDb(), { id: "o1", ownerPhone: "5321234567", fields, photos: [], now: "2026-12-01T10:00:00.000Z" });

describe("offers", () => {
  it("numbers offers per year and starts them in review", () => {
    const first = withOffer();
    const second = createOffer(first.db, { id: "o2", ownerPhone: "5321234567", fields, photos: [], now: "2026-12-02T10:00:00.000Z" });
    expect(first.offer.number).toBe("KZ-2026-0001");
    expect(second.offer.number).toBe("KZ-2026-0002");
    expect(first.offer.status).toBe("inceleniyor");
    expect(first.offer.events[0]?.kind).toBe("olusturuldu");
  });

  it("records status changes with the message for the seller", () => {
    const { db } = withOffer();
    const next = changeOfferStatus(db, "o1", { status: "kabul-edildi", message: "Uygun", quotedPrice: 18000, now: "2026-12-03T10:00:00.000Z" });
    const offer = next.offers[0]!;
    expect(offer.status).toBe("kabul-edildi");
    expect(offer.quotedPrice).toBe(18000);
    expect(offer.events.at(-1)).toMatchObject({ kind: "durum", status: "kabul-edildi", message: "Uygun" });
  });

  it("requires a message when asking the seller for information", () => {
    const { db } = withOffer();
    expect(() => changeOfferStatus(db, "o1", { status: "bilgi-bekleniyor", message: " ", now: "2026-12-03T10:00:00.000Z" })).toThrow();
  });

  it("lets the owner reply only while information is pending, and moves the offer back to review", () => {
    const { db } = withOffer();
    expect(() => addSellerReply(db, "o1", "5321234567", "ek bilgi", [], "2026-12-03T10:00:00.000Z")).toThrow();

    const waiting = changeOfferStatus(db, "o1", { status: "bilgi-bekleniyor", message: "Seri no?", now: "2026-12-03T10:00:00.000Z" });
    expect(() => addSellerReply(waiting, "o1", "5550000000", "ben", [], "2026-12-04T10:00:00.000Z")).toThrow();

    const replied = addSellerReply(waiting, "o1", "5321234567", "Seri no: X", [], "2026-12-04T10:00:00.000Z");
    expect(replied.offers[0]?.status).toBe("inceleniyor");
    expect(replied.offers[0]?.events.at(-1)).toMatchObject({ kind: "kullanici-yaniti", message: "Seri no: X" });
  });

  it("hides internal notes from the seller timeline", () => {
    const { db } = withOffer();
    const noted = addInternalNote(db, "o1", "Fiyat yüksek", "2026-12-03T10:00:00.000Z");
    const changed = changeOfferStatus(noted, "o1", { status: "reddedildi", message: "Şu an alamıyoruz", note: "stok dolu", now: "2026-12-04T10:00:00.000Z" });
    const timeline = sellerTimeline(changed.offers[0]!);
    expect(timeline.some((event) => event.kind === "dahili-not")).toBe(false);
    expect(timeline.every((event) => event.note === undefined)).toBe(true);
    expect(timeline.at(-1)?.message).toBe("Şu an alamıyoruz");
  });

  it("returns only the owner's offers, newest first", () => {
    const first = withOffer();
    const second = createOffer(first.db, { id: "o2", ownerPhone: "5321234567", fields, photos: [], now: "2026-12-05T10:00:00.000Z" });
    const third = createOffer(second.db, { id: "o3", ownerPhone: "5559998877", fields, photos: [], now: "2026-12-06T10:00:00.000Z" });
    expect(offersOf(third.db, "5321234567").map((offer) => offer.id)).toEqual(["o2", "o1"]);
  });

  it("filters offers by component text, status and date range", () => {
    let db: Db = withOffer().db;
    db = createOffer(db, { id: "o2", ownerPhone: "5559998877", fields: { ...fields, gpu: "RX 6700 XT" }, photos: [], now: "2026-12-10T10:00:00.000Z" }).db;
    db = changeOfferStatus(db, "o2", { status: "reddedildi", message: "", now: "2026-12-11T10:00:00.000Z" });

    expect(queryOffers(db.offers, { q: "6700", status: "", from: "", to: "", sort: "yeni" }).map((o) => o.id)).toEqual(["o2"]);
    expect(queryOffers(db.offers, { q: "", status: "inceleniyor", from: "", to: "", sort: "yeni" }).map((o) => o.id)).toEqual(["o1"]);
    expect(queryOffers(db.offers, { q: "", status: "", from: "2026-12-05", to: "", sort: "yeni" }).map((o) => o.id)).toEqual(["o2"]);
    expect(queryOffers(db.offers, { q: "", status: "", from: "", to: "2026-12-01", sort: "yeni" }).map((o) => o.id)).toEqual(["o1"]);
    expect(queryOffers(db.offers, { q: "0553 999", status: "", from: "", to: "", sort: "yeni" }).map((o) => o.id)).toEqual([]);
    expect(queryOffers(db.offers, { q: "555 999", status: "", from: "", to: "", sort: "yeni" }).map((o) => o.id)).toEqual(["o2"]);
  });
});

const listingInput = (overrides: Partial<ListingInput> = {}): ListingInput => ({
  title: "RTX 3070",
  category: "ekran-karti",
  condition: "iyi",
  price: 15000,
  summary: "Temiz kart",
  description: "",
  specs: [{ label: "Bellek", value: "8 GB GDDR6" }],
  photos: [],
  status: "yayinda",
  featured: false,
  ...overrides,
});

describe("price offers", () => {
  const offered = () =>
    changeOfferStatus(withOffer().db, "o1", { status: "teklif-verildi", message: "", quotedPrice: 21000, now: "2026-12-02T10:00:00.000Z" });

  it("needs an amount and keeps it on the offer and in the history", () => {
    expect(() =>
      changeOfferStatus(withOffer().db, "o1", { status: "teklif-verildi", message: "", quotedPrice: null, now: "2026-12-02T10:00:00.000Z" }),
    ).toThrow();
    const offer = offered().offers[0]!;
    expect(offer.quotedPrice).toBe(21000);
    expect(offer.events.at(-1)).toMatchObject({ kind: "durum", status: "teklif-verildi", price: 21000 });
  });

  it("lets only the owner accept or decline, once", () => {
    expect(() => decidePriceOffer(offered(), "o1", "5550000000", true, "", "2026-12-03T10:00:00.000Z")).toThrow();
    const accepted = decidePriceOffer(offered(), "o1", "5321234567", true, "", "2026-12-03T10:00:00.000Z");
    expect(accepted.offers[0]).toMatchObject({ status: "kabul-edildi", quotedPrice: 21000 });
    expect(accepted.offers[0]!.events.at(-1)).toMatchObject({ kind: "satici-karari", status: "kabul-edildi" });
    expect(() => decidePriceOffer(accepted, "o1", "5321234567", false, "", "2026-12-03T11:00:00.000Z")).toThrow();
    const declined = decidePriceOffer(offered(), "o1", "5321234567", false, " 25 bin olur ", "2026-12-03T10:00:00.000Z");
    expect(declined.offers[0]!.status).toBe("reddedildi");
    expect(declined.offers[0]!.events.at(-1)?.message).toBe("25 bin olur");
  });

  it("cannot be answered while no price offer is waiting", () => {
    expect(() => decidePriceOffer(withOffer().db, "o1", "5321234567", true, "", "2026-12-03T10:00:00.000Z")).toThrow();
  });
});

describe("listings", () => {
  it("creates and updates listings, stamping the sale date once", () => {
    const created = saveListing(emptyDb(), { id: "l1", input: listingInput(), now: "2026-12-01T10:00:00.000Z" });
    expect(created.listing.soldAt).toBeNull();

    const sold = setListingStatus(created.db, "l1", "satildi", "2026-12-02T10:00:00.000Z");
    expect(sold.listings[0]?.soldAt).toBe("2026-12-02T10:00:00.000Z");

    const edited = saveListing(sold, { id: "l1", input: listingInput({ status: "satildi", price: 14000 }), now: "2026-12-03T10:00:00.000Z" });
    expect(edited.listing.soldAt).toBe("2026-12-02T10:00:00.000Z");
    expect(edited.listing.createdAt).toBe("2026-12-01T10:00:00.000Z");
    expect(edited.db.listings).toHaveLength(1);
  });

  it("shows only published listings to visitors, with sold ones optional and last", () => {
    let db = emptyDb();
    db = saveListing(db, { id: "a", input: listingInput({ title: "Ekran kartı A", price: 9000 }), now: "2026-12-01T10:00:00.000Z" }).db;
    db = saveListing(db, { id: "b", input: listingInput({ title: "İşlemci B", category: "islemci", price: 4000 }), now: "2026-12-02T10:00:00.000Z" }).db;
    db = saveListing(db, { id: "c", input: listingInput({ title: "Taslak C", status: "taslak" }), now: "2026-12-03T10:00:00.000Z" }).db;
    db = saveListing(db, { id: "d", input: listingInput({ title: "Satılan D", status: "satildi", price: 1000 }), now: "2026-12-04T10:00:00.000Z" }).db;

    const base = emptyListingQuery;
    expect(queryListings(db.listings, base).map((l) => l.id)).toEqual(["b", "a"]);
    expect(queryListings(db.listings, { ...base, includeSold: true, sort: "fiyat-artan" }).map((l) => l.id)).toEqual(["b", "a", "d"]);
    expect(queryListings(db.listings, { ...base, categories: ["islemci"] }).map((l) => l.id)).toEqual(["b"]);
    expect(queryListings(db.listings, { ...base, minPrice: 5000 }).map((l) => l.id)).toEqual(["a"]);
    expect(queryListings(db.listings, { ...base, q: "işlemci" }).map((l) => l.id)).toEqual(["b"]);
    expect(queryListings(db.listings, { ...base, q: "İŞLEMCİ" }).map((l) => l.id)).toEqual(["b"]);
    expect(queryListings(db.listings, { ...base, q: "gddr6" }).map((l) => l.id)).toEqual(["b", "a"]);
  });

  it("shows reserved listings after available ones and before sold ones", () => {
    let db = emptyDb();
    db = saveListing(db, { id: "a", input: listingInput({ title: "A" }), now: "2026-12-01T10:00:00.000Z" }).db;
    db = saveListing(db, { id: "r", input: listingInput({ title: "R", status: "rezerve" }), now: "2026-12-05T10:00:00.000Z" }).db;
    db = saveListing(db, { id: "s", input: listingInput({ title: "S", status: "satildi" }), now: "2026-12-06T10:00:00.000Z" }).db;
    const base = { ...emptyListingQuery, includeSold: true };
    expect(queryListings(db.listings, base).map((l) => l.id)).toEqual(["a", "r", "s"]);
    expect(queryListings(db.listings, { ...base, availableOnly: true }).map((l) => l.id)).toEqual(["a", "s"]);
  });

  it("filters by several categories, conditions, brands and extras, and every search word", () => {
    let db = emptyDb();
    const add = (id: string, input: Partial<ListingInput>, day: number) => {
      db = saveListing(db, { id, input: listingInput(input), now: `2026-12-0${day}T10:00:00.000Z` }).db;
    };
    add("k", { title: "Mekanik klavye", category: "klavye", brand: "Logitech", hasBox: true, condition: "cok-iyi", price: 1500 }, 1);
    add("m", { title: "Kablosuz mouse", category: "mouse", brand: "logitech ", hasBox: true, hasInvoice: true, price: 700 }, 2);
    add("t", { title: "iPhone 13 128 GB", category: "telefon", brand: "Apple", warranty: true, hasInvoice: true, price: 21000 }, 3);
    add(
      "g",
      {
        title: "RTX 3070",
        category: "ekran-karti",
        price: 14000,
        inspection: { checkedAt: "2026-12-01", checkedBy: "Kurozen", items: [{ id: "stres", label: "Stres testi", result: "ok" }], photos: [] },
      },
      4,
    );
    const ids = (query: Partial<typeof emptyListingQuery>) => queryListings(db.listings, { ...emptyListingQuery, ...query }).map((l) => l.id);

    expect(ids({ categories: ["klavye", "mouse"] })).toEqual(["m", "k"]);
    expect(ids({ conditions: ["cok-iyi"] })).toEqual(["k"]);
    expect(ids({ brands: ["logitech"] })).toEqual(["m", "k"]);
    expect(ids({ extras: ["kutulu", "faturali"] })).toEqual(["m"]);
    expect(ids({ extras: ["garantili"] })).toEqual(["t"]);
    expect(ids({ extras: ["raporlu"] })).toEqual(["g"]);
    expect(ids({ q: "128 iphone" })).toEqual(["t"]);
    expect(ids({ q: "apple" })).toEqual(["t"]);
    expect(ids({ q: "IPHONE" })).toEqual(["t"]);
    expect(ids({ q: "LOGITECH" })).toEqual(["m", "k"]);
    expect(ids({ sort: "eski" })).toEqual(["k", "m", "t", "g"]);

    const facets = listingFacets(db.listings, { ...emptyListingQuery, categories: ["klavye"], brands: ["logitech"] });
    // Category counts ignore the category filter but keep the brand filter.
    expect(facets.categories).toEqual({ klavye: 1, mouse: 1 });
    // Brand counts ignore the brand filter: the spelling used most is shown.
    expect(facets.brands).toEqual([{ key: "logitech", label: "Logitech", count: 1 }]);
    expect(facets.extras).toEqual({ kutulu: 1, faturali: 0, garantili: 0, raporlu: 0 });
    expect(facets.price).toEqual({ min: 1500, max: 1500 });
    expect(listingFacets(db.listings, emptyListingQuery).price).toEqual({ min: 700, max: 21000 });
  });
});

describe("bundle interests (Birlikte almak istiyorum)", () => {
  const threeListings = () => {
    let db = emptyDb();
    for (const [id, title, price] of [["l1", "RTX 3070", 9000], ["l2", "Ryzen 5 5600", 3500], ["l3", "B550", 2500]] as const) {
      db = saveListing(db, { id, input: { ...listingInput(), title, price }, now: "2026-12-01T10:00:00.000Z" }).db;
    }
    return db;
  };
  const send = (db: Db, listingIds: string[]) =>
    addBundleInterest(db, { id: "b1", listingIds, name: " Ali ", phone: "5321234567", message: " Hepsi ", now: "2026-12-02T10:00:00.000Z" });

  it("stores one interest for all the listings, with their titles and prices at the time", () => {
    const next = send(threeListings(), ["l1", "l2", "l3"]);
    expect(next.interests[0]).toMatchObject({
      id: "b1",
      listingId: "l1",
      listingTitle: "RTX 3070 + Ryzen 5 5600 + 1 ilan daha",
      name: "Ali",
      message: "Hepsi",
      handled: false,
      bundle: [
        { listingId: "l1", title: "RTX 3070", price: 9000 },
        { listingId: "l2", title: "Ryzen 5 5600", price: 3500 },
        { listingId: "l3", title: "B550", price: 2500 },
      ],
    });
    expect(bundleTotal(next.interests[0]?.bundle ?? [])).toBe(15000);
  });

  it("needs 2 to 5 different listings", () => {
    const db = threeListings();
    expect(() => send(db, ["l1"])).toThrow("2 ile 5");
    expect(() => send(db, ["l1", "l1"])).toThrow("2 ile 5");
    expect(() => send(db, ["l1", "l2", "l3", "l4", "l5", "l6"])).toThrow("2 ile 5");
    expect(BUNDLE_MAX).toBe(5);
  });

  it("refuses a listing that is not on sale", () => {
    const db = threeListings();
    const reserved = { ...db, listings: db.listings.map((item) => (item.id === "l2" ? { ...item, status: "rezerve" as const } : item)) };
    expect(() => send(reserved, ["l1", "l2"])).toThrow("Ryzen 5 5600");
    expect(() => send(db, ["l1", "yok"])).toThrow("artık yayında değil");
  });

  it("sets and clears the package price only on bundle interests", () => {
    const db = send(threeListings(), ["l1", "l2"]);
    const quoted = setBundleQuote(db, "b1", { price: 12000, note: " Birlikte 12.000 " }, "2026-12-03T10:00:00.000Z");
    expect(quoted.interests[0]?.bundleQuote).toEqual({ price: 12000, note: "Birlikte 12.000", at: "2026-12-03T10:00:00.000Z" });
    expect(setBundleQuote(quoted, "b1", null, "2026-12-04T10:00:00.000Z").interests[0]?.bundleQuote).toBeUndefined();
    expect(() => setBundleQuote(db, "b1", { price: 0, note: "" }, "2026-12-03T10:00:00.000Z")).toThrow("rakamla");
    const single = addInterest(db, { id: "i9", listingId: "l3", name: "Veli", phone: "5329876543", message: "", now: "2026-12-02T10:00:00.000Z" });
    expect(() => setBundleQuote(single, "i9", { price: 100, note: "" }, "2026-12-03T10:00:00.000Z")).toThrow();
  });
});

describe("interests", () => {
  it("stores interest notes with the listing title", () => {
    const { db } = saveListing(emptyDb(), { id: "l1", input: listingInput(), now: "2026-12-01T10:00:00.000Z" });
    const next = addInterest(db, { id: "i1", listingId: "l1", name: "Ali", phone: "5321234567", message: "", now: "2026-12-02T10:00:00.000Z" });
    expect(next.interests[0]).toMatchObject({ listingTitle: "RTX 3070", handled: false });
  });

  const twoInterests = () => {
    const { db } = saveListing(emptyDb(), { id: "l1", input: listingInput(), now: "2026-12-01T10:00:00.000Z" });
    const one = addInterest(db, { id: "i1", listingId: "l1", name: "Ali", phone: "5321234567", message: "", now: "2026-12-02T10:00:00.000Z" });
    const two = addInterest(one, { id: "i2", listingId: "l1", name: "Veli", phone: "5329876543", message: "", now: "2026-12-02T11:00:00.000Z" });
    return {
      ...two,
      interests: two.interests.map((interest) =>
        interest.id === "i1"
          ? { ...interest, visit: { options: [{ date: "2026-12-04", slot: "aksam" as const }], status: "bekliyor" as const } }
          : interest,
      ),
    };
  };

  it("confirms a visit time without touching other interests", () => {
    const db = twoInterests();
    const next = confirmVisit(db, "i1", { date: "2026-12-04", slot: "aksam" }, "2026-12-03T09:00:00.000Z");
    const confirmed = next.interests.find((interest) => interest.id === "i1");
    expect(confirmed?.visit).toEqual({
      options: [{ date: "2026-12-04", slot: "aksam" }],
      status: "onaylandi",
      time: { date: "2026-12-04", slot: "aksam" },
      changedAt: "2026-12-03T09:00:00.000Z",
    });
    expect(next.interests.find((interest) => interest.id === "i2")).toEqual(db.interests.find((interest) => interest.id === "i2"));
  });

  it("proposes a time to an interest that picked none", () => {
    const next = proposeVisit(twoInterests(), "i2", { date: "2026-12-05", slot: "sabah" }, "2026-12-03T09:00:00.000Z");
    expect(next.interests.find((interest) => interest.id === "i2")?.visit).toEqual({
      options: [],
      status: "onerildi",
      time: { date: "2026-12-05", slot: "sabah" },
      changedAt: "2026-12-03T09:00:00.000Z",
    });
  });

  it("lists a phone's interests, newest first", () => {
    expect(interestsOf(twoInterests(), "5321234567").map((interest) => interest.id)).toEqual(["i1"]);
    expect(interestsOf(twoInterests(), "5550000000")).toEqual([]);
  });
});

describe("part requests", () => {
  const base = (db: Db) =>
    addPartRequest(db, {
      id: "talep_1",
      part: "  RTX 3060 12 GB ",
      category: "ekran-karti",
      maxBudget: 10000,
      note: "",
      name: " Ali ",
      phone: "5321112233",
      now: "2026-12-01T10:00:00.000Z",
    });

  it("adds a trimmed, open request at the top", () => {
    const db = base(emptyDb());
    expect(db.requests[0]).toMatchObject({ part: "RTX 3060 12 GB", name: "Ali", handled: false, createdAt: "2026-12-01T10:00:00.000Z" });
  });

  it("marks handled, filters by owner and deletes", () => {
    let db = base(emptyDb());
    db = setPartRequestHandled(db, "talep_1", true);
    expect(db.requests[0]?.handled).toBe(true);
    expect(partRequestsOf(db, "5321112233")).toHaveLength(1);
    expect(partRequestsOf(db, "5550001122")).toHaveLength(0);
    expect(deletePartRequest(db, "talep_1").requests).toHaveLength(0);
  });

  it("upgrades data saved before requests existed", () => {
    const old = { ...emptyDb(), requests: undefined } as unknown as Db;
    expect(upgradeDb(old).requests).toEqual([]);
  });

  it("drops retired stock photos from sample listings", () => {
    const db = seedDb(new Date("2026-12-10T10:00:00.000Z"));
    const legacy: Db = {
      ...db,
      listings: db.listings.map((listing, index) =>
        index === 0
          ? {
              ...listing,
              photos: [
                { kind: "url", src: "/demo/psu.svg", alt: "x" },
                { kind: "url", src: "/kategoriler/ram.webp", alt: "z" },
                { kind: "stored", id: "p1", alt: "y" },
              ],
            }
          : listing,
      ),
    };
    const upgraded = upgradeDb(legacy);
    expect(upgraded.listings[0]!.photos).toEqual([{ kind: "stored", id: "p1", alt: "y" }]);
    expect(upgraded.listings[1]).toBe(legacy.listings[1]);
  });

  it("matches published listings by category, budget and words", () => {
    const db = seedDb(new Date("2026-12-10T10:00:00.000Z"));
    const request = { ...base(emptyDb()).requests[0]!, part: "RTX 3070", maxBudget: 20000 };
    expect(matchingListings(db, request).map((listing) => listing.id)).toEqual(["ornek-rtx-3070"]);
    expect(matchingListings(db, { ...request, maxBudget: 10000 })).toHaveLength(0);
    expect(matchingListings(db, { ...request, part: "RX 7900" })).toHaveLength(0);
  });

  it("finds the open requests a listing answers", () => {
    const db = { ...seedDb(new Date("2026-12-10T10:00:00.000Z")), requests: [] as Db["requests"] };
    const request = { ...base(emptyDb()).requests[0]!, part: "RTX 3070", maxBudget: 20000 };
    const listing = db.listings.find((item) => item.id === "ornek-rtx-3070")!;
    expect(matchingRequests({ ...db, requests: [request] }, listing).map((item) => item.id)).toEqual(["talep_1"]);
    expect(matchingRequests({ ...db, requests: [{ ...request, handled: true }] }, listing)).toHaveLength(0);
    expect(matchingRequests({ ...db, requests: [request] }, { ...listing, status: "satildi" })).toHaveLength(0);
  });
});

describe("listing stats", () => {
  it("counts views and favorites per listing, never below zero, and forgets deleted listings", () => {
    let db = seedDb(new Date("2026-12-10T10:00:00.000Z"));
    const id = db.listings[0]!.id;
    expect(statsOf(db, id)).toEqual({ views: 0, favorites: 0 });
    db = recordListingView(recordListingView(db, id), id);
    db = recordFavorite(db, id, true);
    db = recordFavorite(recordFavorite(db, id, false), id, false);
    expect(statsOf(db, id)).toEqual({ views: 2, favorites: 0 });
    expect(recordListingView(db, "yok")).toBe(db);
    expect(deleteListing(db, id).stats[id]).toBeUndefined();
  });

  it("starts old saved data with empty stats", () => {
    const old = { ...emptyDb(), stats: undefined } as unknown as Db;
    expect(upgradeDb(old).stats).toEqual({});
  });
});

describe("attribute filters", () => {
  const laptop = (id: string, title: string, attributes: ListingInput["attributes"], price = 20000) =>
    ({ id, input: listingInput({ title, category: "dizustu", price, attributes }) });
  const build = () => {
    let db = emptyDb();
    const items = [
      laptop("l8", "Dizüstü 8", { ramGb: 8, os: "Windows 11", touchscreen: false }),
      laptop("l16", "Dizüstü 16", { ramGb: 16, os: "Windows 11", touchscreen: true, cpuModel: "MacBook Pro M2 Pro" }),
      laptop("l32", "Dizüstü 32", { ramGb: 32, os: "Linux", touchscreen: true }),
      laptop("lnone", "Dizüstü bilgisiz", undefined),
    ];
    items.forEach((item, index) => {
      db = saveListing(db, { ...item, now: `2026-12-0${index + 1}T10:00:00.000Z` }).db;
    });
    return db;
  };
  const query = (attributes: ListingQuery["attributes"], extra: Partial<ListingQuery> = {}): ListingQuery => ({
    ...emptyListingQuery, categories: ["dizustu"], attributes, ...extra,
  });
  const ids = (db: Db, q: ListingQuery) => queryListings(db.listings, q).map((l) => l.id).sort();

  it("drops listings without the value and counts them as missing", () => {
    const db = build();
    const q = query({ touchscreen: { kind: "boolean" } });
    expect(ids(db, q)).toEqual(["l16", "l32"]);
    expect(listingFacets(db.listings, q).missing).toBe(1);
    expect(listingFacets(db.listings, query({})).missing).toBe(0);
  });

  it("counts select options with every other filter but its own", () => {
    const db = build();
    const facets = listingFacets(db.listings, query({ os: { kind: "select", values: ["Linux"] }, touchscreen: { kind: "boolean" } }));
    expect(facets.attributes.os?.options).toEqual({ "Windows 11": 1, Linux: 1 });
    expect(facets.attributes.touchscreen?.yes).toBe(1);
    expect(facets.attributes.ramGb?.range).toEqual({ min: 32, max: 32 });
  });

  it("includes both ends of a number range", () => {
    const db = build();
    expect(ids(db, query({ ramGb: { kind: "number", min: 16, max: null } }))).toEqual(["l16", "l32"]);
    expect(ids(db, query({ ramGb: { kind: "number", min: 8, max: 16 } }))).toEqual(["l16", "l8"]);
  });

  it("finds text details in search", () => {
    const db = build();
    expect(ids(db, { ...emptyListingQuery, q: "M2 Pro" })).toEqual(["l16"]);
  });
});


describe("price history", () => {
  const NOW = "2026-12-01T10:00:00.000Z";
  const LATER = "2026-12-03T10:00:00.000Z";
  const addDays = (iso: string, days: number) => new Date(new Date(iso).getTime() + days * 86_400_000);
  const listing = (patch: Partial<Listing>): Listing => ({
    ...saveListing(emptyDb(), { id: "p1", input: listingInput({ price: 10000 }), now: NOW }).listing,
    ...patch,
  });

  it("remembers the old price when it drops and forgets it when it rises", () => {
    const drop = applyPriceChange(listing({ price: 10000 }), listing({ price: 9000 }), NOW);
    expect(drop).toMatchObject({ price: 9000, previousPrice: 10000, priceDroppedAt: NOW });
    expect(applyPriceChange(drop, listing({ price: 9500, previousPrice: 99999 }), LATER)).not.toHaveProperty("previousPrice");
    expect(applyPriceChange(drop, { ...drop, title: "Yeni başlık" }, LATER)).toMatchObject({ previousPrice: 10000, priceDroppedAt: NOW });
    expect(applyPriceChange(null, listing({ price: 9000, previousPrice: 12000 }), NOW)).not.toHaveProperty("previousPrice");
  });

  it("ignores a previous price the editor sent when the price did not change", () => {
    const same = applyPriceChange(listing({ price: 10000 }), listing({ price: 10000, previousPrice: 50000, priceDroppedAt: NOW }), LATER);
    expect(same).not.toHaveProperty("previousPrice");
    expect(same).not.toHaveProperty("priceDroppedAt");
  });

  it("shows the drop for 14 days and never on a sold listing", () => {
    const drop = applyPriceChange(listing({ price: 10000 }), listing({ price: 9000 }), NOW);
    expect(PRICE_DROP_DAYS).toBe(14);
    expect(priceDrop(drop, addDays(NOW, 13))).toEqual({ from: 10000, to: 9000 });
    expect(priceDrop(drop, addDays(NOW, 15))).toBeNull();
    expect(priceDrop({ ...drop, status: "satildi" }, addDays(NOW, 1))).toBeNull();
    expect(priceDrop(listing({}), addDays(NOW, 1))).toBeNull();
  });

  it("applies the rule on every save", () => {
    let db = saveListing(emptyDb(), { id: "p1", input: listingInput({ price: 10000 }), now: NOW }).db;
    db = saveListing(db, { id: "p1", input: listingInput({ price: 9000 }), now: LATER }).db;
    expect(db.listings[0]).toMatchObject({ previousPrice: 10000, priceDroppedAt: LATER });
    db = setListingStatus(db, "p1", "rezerve", "2026-12-04T10:00:00.000Z");
    expect(db.listings[0]).toMatchObject({ previousPrice: 10000, priceDroppedAt: LATER });
  });
});

describe("trade offers", () => {
  const trade = { listingId: "l1", listingTitle: "RTX 3070 (kayıttaki)", listingPrice: 20000 };

  it("computes the difference only from a real quoted price", () => {
    expect(tradeDifference(20000, null)).toBeNull();
    expect(tradeDifference(20000, 15000)).toBe(5000);
    expect(tradeDifference(20000, 25000)).toBe(-5000);
  });

  it("prefers the live listing's title and price", () => {
    expect(tradeInfo(trade, { title: "RTX 3070", price: 18000, status: "yayinda" }, 15000)).toEqual({
      title: "RTX 3070",
      price: 18000,
      available: true,
      difference: 3000,
    });
    expect(tradeInfo(trade, { title: "RTX 3070", price: 18000, status: "rezerve" }, null)).toMatchObject({ available: true, difference: null });
  });

  it("shows no difference when the listing is sold or gone", () => {
    expect(tradeInfo(trade, { title: "RTX 3070", price: null, status: "satildi" }, 15000)).toEqual({
      title: "RTX 3070",
      price: 20000,
      available: false,
      difference: null,
    });
    expect(tradeInfo(trade, null, 15000)).toEqual({ title: "RTX 3070 (kayıttaki)", price: 20000, available: false, difference: null });
  });
});

describe("build requests", () => {
  const input = (id: string, phone: string) => ({
    id,
    budget: 30000,
    usage: "oyun" as const,
    apps: " Valorant ",
    includeMonitor: false,
    includePeripherals: true,
    note: "",
    name: " Deniz ",
    phone,
    now: "2026-12-13T10:00:00.000Z",
  });
  const two = () => addBuildRequest(addBuildRequest(emptyDb(), input("s1", "5321112233")), input("s2", "5329998877"));

  it("stores a request trimmed and waiting", () => {
    expect(two().builds.find((build) => build.id === "s1")).toMatchObject({ apps: "Valorant", name: "Deniz", handled: false, createdAt: "2026-12-13T10:00:00.000Z" });
  });

  it("writes a proposal: trimmed text, its time, at most 6 listings", () => {
    const next = setBuildProposal(two(), "s1", { text: "  Öneri metni \n", listingIds: ["a", "b", "c", "d", "e", "f", "g"] }, "2026-12-14T09:00:00.000Z");
    expect(next.builds.find((build) => build.id === "s1")?.proposal).toEqual({
      text: "Öneri metni",
      listingIds: ["a", "b", "c", "d", "e", "f"],
      at: "2026-12-14T09:00:00.000Z",
    });
    expect(next.builds.find((build) => build.id === "s2")?.proposal).toBeUndefined();
  });

  it("marks handled and lists a phone's own requests", () => {
    expect(setBuildHandled(two(), "s2", true).builds.find((build) => build.id === "s2")?.handled).toBe(true);
    expect(buildsOf(two(), "5321112233").map((build) => build.id)).toEqual(["s1"]);
  });

  it("deletes one request and keeps the others", () => {
    expect(deleteBuildRequest(two(), "s1").builds.map((build) => build.id)).toEqual(["s2"]);
  });

  it("upgrades data saved before build requests existed", () => {
    const old = { ...emptyDb(), builds: undefined } as unknown as Db;
    expect(upgradeDb(old).builds).toEqual([]);
  });
});

