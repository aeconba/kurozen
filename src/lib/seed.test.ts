import { attributeErrors } from "./attributes";
import { describe, expect, it } from "vitest";
import { emptyListingQuery, queryListings, offersOf } from "./domain";
import { DEMO_SELLER_PHONE, seedDb } from "./seed";

describe("seed data", () => {
  const db = seedDb(new Date("2026-12-11T12:00:00.000Z"));

  it("marks every record as a sample", () => {
    expect(db.listings.every((listing) => listing.isSample)).toBe(true);
    expect(db.offers.every((offer) => offer.isSample)).toBe(true);
  });

  it("publishes sample listings without stock photos and keeps drafts hidden", () => {
    const visible = queryListings(db.listings, { ...emptyListingQuery, includeSold: true });
    expect(visible.length).toBe(8);
    expect(visible.every((listing) => listing.photos.length === 0)).toBe(true);
    expect(visible.some((listing) => listing.status === "satildi")).toBe(true);
  });

  it("gives every sample valid category details", () => {
    for (const listing of db.listings) {
      expect(listing.attributes, listing.id).toBeDefined();
      expect(attributeErrors(listing.category, listing.attributes ?? {}), listing.id).toEqual({});
    }
  });

  it("gives the demo seller one offer in each open state", () => {
    const statuses = offersOf(db, DEMO_SELLER_PHONE).map((offer) => offer.status).sort();
    expect(statuses).toEqual(["bilgi-bekleniyor", "inceleniyor", "kabul-edildi"]);
    expect(new Set(db.offers.map((offer) => offer.number)).size).toBe(db.offers.length);
  });
});
