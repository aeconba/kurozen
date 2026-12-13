import { describe, expect, it } from "vitest";
import {
  activityFeed,
  adminSearch,
  elapsed,
  inventory,
  isStale,
  neighbors,
  pipeline,
  stockByCategory,
  timeAgo,
  workQueue,
} from "./admin";
import { addSellerReply, changeOfferStatus, createOffer, duplicateListing, emptyDb } from "./domain";
import { categories } from "./labels";
import { seedDb } from "./seed";
import { emptyOfferFields } from "./validation";

const now = new Date("2026-12-11T12:00:00.000Z").getTime();
const fields = {
  ...emptyOfferFields(),
  title: "Oyun PC",
  cpu: "Ryzen 5 5600",
  gpu: "RTX 3060",
  ram: "16 GB",
  storage: "1 TB",
  usage: "Az",
  expectedPrice: "20.000",
};

describe("time helpers", () => {
  it("describes elapsed time in Turkish", () => {
    expect(elapsed("2026-12-11T11:59:30.000Z", now)).toBe("az önce");
    expect(timeAgo("2026-12-11T11:48:00.000Z", now)).toBe("12 dk önce");
    expect(elapsed("2026-12-11T09:00:00.000Z", now)).toBe("3 saat");
    expect(elapsed("2026-12-09T12:00:00.000Z", now)).toBe("2 gün");
    expect(elapsed("2026-11-13T12:00:00.000Z", now)).toBe("4 hafta");
  });

  it("flags anything waiting a day or more", () => {
    expect(isStale("2026-12-10T12:00:00.000Z", now)).toBe(true);
    expect(isStale("2026-12-11T00:00:00.000Z", now)).toBe(false);
  });
});

describe("work queue", () => {
  it("lists offers in review, open interests and requests, oldest first", () => {
    let db = createOffer(emptyDb(), {
      id: "o1",
      ownerPhone: "5321234567",
      fields,
      photos: [],
      now: "2026-12-05T10:00:00.000Z",
    }).db;
    db = createOffer(db, {
      id: "o2",
      ownerPhone: "5321234567",
      fields,
      photos: [],
      now: "2026-12-03T10:00:00.000Z",
    }).db;
    db = changeOfferStatus(db, "o2", {
      status: "bilgi-bekleniyor",
      message: "Foto?",
      note: "",
      quotedPrice: null,
      now: "2026-12-04T10:00:00.000Z",
    });
    db = {
      ...db,
      interests: [
        {
          id: "i1",
          listingId: "l1",
          listingTitle: "RTX",
          name: "Ali",
          phone: "5330000000",
          message: "",
          createdAt: "2026-12-01T10:00:00.000Z",
          handled: false,
        },
        {
          id: "i2",
          listingId: "l1",
          listingTitle: "RTX",
          name: "Veli",
          phone: "5330000001",
          message: "",
          createdAt: "2026-12-02T10:00:00.000Z",
          handled: true,
        },
      ],
    };
    // o2 waits on the seller, i2 is done: neither is on the team's list.
    expect(workQueue(db).map((item) => item.id)).toEqual(["i1", "o1"]);
  });

  it("counts a seller reply as the start of the wait", () => {
    let db = createOffer(emptyDb(), {
      id: "o1",
      ownerPhone: "5321234567",
      fields,
      photos: [],
      now: "2026-12-01T10:00:00.000Z",
    }).db;
    db = changeOfferStatus(db, "o1", {
      status: "bilgi-bekleniyor",
      message: "Foto?",
      note: "",
      quotedPrice: null,
      now: "2026-12-02T10:00:00.000Z",
    });
    db = addSellerReply(db, "o1", "5321234567", "Ekledim", [], "2026-12-10T10:00:00.000Z");
    const [item] = workQueue(db);
    expect(item?.since).toBe("2026-12-10T10:00:00.000Z");
    expect(item?.detail).toContain("satıcı yanıtladı");
  });
});

describe("dashboard figures", () => {
  it("are computed from the stored records", () => {
    const db = seedDb(new Date(now));
    const counts = pipeline(db);
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(db.offers.length);
    const stock = inventory(db);
    const live = db.listings.filter((listing) => listing.status === "yayinda");
    expect(stock.live).toBe(live.length);
    expect(stock.liveValue).toBe(live.reduce((sum, listing) => sum + listing.price, 0));
  });

  it("feeds the latest activity first", () => {
    const feed = activityFeed(seedDb(new Date(now)), 5);
    expect(feed.length).toBeLessThanOrEqual(5);
    const times = feed.map((item) => item.at);
    expect([...times].sort().reverse()).toEqual(times);
  });
});

describe("admin search", () => {
  it("finds offers by number and phone, listings by title", () => {
    const db = seedDb(new Date(now));
    const offer = db.offers[0]!;
    expect(adminSearch(db, offer.number).some((result) => result.id === offer.id)).toBe(true);
    expect(adminSearch(db, `0${offer.ownerPhone.slice(0, 6)}`).some((result) => result.id === offer.id)).toBe(true);
    const listing = db.listings[0]!;
    expect(adminSearch(db, listing.title.slice(0, 8)).some((result) => result.id === listing.id)).toBe(true);
    expect(adminSearch(db, "x")).toEqual([]);
  });
});

describe("helpers", () => {
  it("pages through a list", () => {
    const items = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(neighbors(items, "b")).toMatchObject({ previous: { id: "a" }, next: { id: "c" }, index: 1, total: 3 });
    expect(neighbors(items, "a").previous).toBeUndefined();
  });

  it("duplicates a listing as an unfeatured draft without photos", () => {
    const db = seedDb(new Date(now));
    const source = db.listings.find((listing) => listing.featured) ?? db.listings[0]!;
    const { db: next, listing } = duplicateListing(db, source.id, "kopya", "2026-12-11T10:00:00.000Z");
    expect(next.listings).toHaveLength(db.listings.length + 1);
    expect(listing).toMatchObject({
      status: "taslak",
      featured: false,
      photos: [],
      isSample: false,
      price: source.price,
    });
    expect(listing.title).toBe(`${source.title} (kopya)`);
  });
});

describe("stockByCategory", () => {
  it("counts drafts and published listings per category and groups the same part", () => {
    const now = "2026-12-10T10:00:00.000Z";
    let db = seedDb(new Date(now));
    const gpu = db.listings.find((listing) => listing.category === "ekran-karti")!;
    db = duplicateListing(db, gpu.id, "kopya-1", now).db;
    db = { ...db, listings: db.listings.map((listing) => (listing.id === "kopya-1" ? { ...listing, title: gpu.title } : listing)) };
    const stock = stockByCategory(db);
    const gpus = stock.find((row) => row.category === "ekran-karti")!;
    expect(gpus.inHand).toBe(2);
    expect(gpus.live).toBe(1);
    expect(gpus.drafts).toBe(1);
    expect(gpus.items).toEqual([expect.objectContaining({ title: gpu.title, count: 2, live: 1, drafts: 1, value: gpu.price * 2 })]);
    const psu = stock.find((row) => row.category === "guc-kaynagi")!;
    expect(psu.inHand).toBe(0);
    expect(psu.sold).toBe(1);
    expect(stock.map((row) => row.category)).toHaveLength(categories.length);
  });
});

