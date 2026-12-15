import { describe, expect, it } from "vitest";
import { businessReport, parseAmount, profitCoverage, type ListingCost, type ReportListing, type ReportOffer, type ReportSale } from "./business";

const now = new Date("2026-12-15T09:00:00Z");
const listing = (id: string, over: Partial<ReportListing> = {}): ReportListing => ({
  id, title: id, category: "ekran-karti", price: 10000, status: "yayinda", createdAt: "2026-12-01T09:00:00Z", isSample: false, ...over,
});
const sale = (listingId: string, price: number, deliveredAt: string): ReportSale => ({ listingId, listingTitle: listingId, price, deliveredAt });
const cost = (listingId: string, purchaseCost: number | null, extraCost = 0): ListingCost => ({ listingId, purchaseCost, extraCost, note: "", updatedAt: "2026-12-01T09:00:00Z" });
const report = (input: Partial<Parameters<typeof businessReport>[0]>) => businessReport({ listings: [], sales: [], costs: [], offers: [], now, ...input });

describe("businessReport", () => {
  it("lists the last twelve months, newest first, empty ones included", () => {
    const months = report({}).months;
    expect(months).toHaveLength(12);
    expect(months[0]?.month).toBe("2026-12");
    expect(months[11]?.month).toBe("2026-01");
    expect(months[3]).toEqual({ month: "2026-09", sold: 0, revenue: 0, profit: 0, profitSales: 0, bought: 0, paid: 0 });
  });

  it("counts profit only for sales whose purchase cost is known, and says on how many", () => {
    const listings = [listing("a", { status: "satildi" }), listing("b", { status: "satildi" })];
    const month = report({ listings, sales: [sale("a", 12000, "2026-12-10"), sale("b", 8000, "2026-12-11")], costs: [cost("a", 9000, 500)] }).months[0];
    expect(month).toMatchObject({ sold: 2, revenue: 20000, profit: 2500, profitSales: 1 });
  });

  it("treats a cost of 0 as known", () => {
    const month = report({ listings: [listing("a")], sales: [sale("a", 3000, "2026-12-10")], costs: [cost("a", 0)] }).months[0];
    expect(month).toMatchObject({ profit: 3000, profitSales: 1 });
  });

  it("ignores extra costs alone (no purchase cost)", () => {
    const month = report({ sales: [sale("a", 3000, "2026-12-10")], costs: [cost("a", null, 400)] }).months[0];
    expect(month).toMatchObject({ profit: 0, profitSales: 0, revenue: 3000 });
  });

  it("keeps the sale of a deleted listing in revenue and costs of deleted listings out of stock", () => {
    const result = report({ sales: [sale("gone", 5000, "2026-11-30")], costs: [cost("gone", 4000)] });
    expect(result.months[1]).toMatchObject({ month: "2026-11", sold: 1, revenue: 5000, profit: 1000 });
    expect(result.stock).toEqual([]);
    expect(result.speed.medianDays).toBeNull();
  });

  it("puts purchases (accepted offers) in their Istanbul month", () => {
    const offers: ReportOffer[] = [
      { status: "kabul-edildi", quotedPrice: 7000, updatedAt: "2026-11-30T21:30:00Z", isSample: false }, // 1 Dec, 00:30 in Istanbul
      { status: "kabul-edildi", quotedPrice: 5000, updatedAt: "2026-12-05T10:00:00Z", isSample: true },
      { status: "reddedildi", quotedPrice: 9000, updatedAt: "2026-12-05T10:00:00Z", isSample: false },
    ];
    expect(report({ offers }).months[0]).toMatchObject({ bought: 1, paid: 7000 });
  });

  it("lists stock on sale by waiting time, longest first, without samples or sold listings", () => {
    const listings = [
      listing("new", { createdAt: "2026-12-14T09:00:00Z" }),
      listing("old", { createdAt: "2026-09-16T09:00:00Z", status: "rezerve", price: 4000 }),
      listing("sample", { isSample: true }),
      listing("sold", { status: "satildi" }),
      listing("draft", { status: "taslak" }),
    ];
    const result = report({ listings, costs: [cost("old", 3000, 200)] });
    expect(result.stock.map((item) => [item.listingId, item.days, item.cost])).toEqual([["old", 90, 3200], ["new", 1, null]]);
    expect(result.stockValue).toEqual({ count: 2, price: 14000, cost: 3200, costed: 1 });
  });

  it("measures how fast things sell, overall and by category, over the last year", () => {
    const listings = [
      listing("a", { createdAt: "2026-12-01T09:00:00Z", status: "satildi" }),
      listing("b", { createdAt: "2026-11-01T09:00:00Z", status: "satildi" }),
      listing("c", { createdAt: "2026-11-20T09:00:00Z", status: "satildi", category: "islemci" }),
      listing("d", { createdAt: "2024-01-01T09:00:00Z", status: "satildi" }),
    ];
    const sales = [sale("a", 1, "2026-12-05"), sale("b", 1, "2026-12-01"), sale("c", 1, "2026-11-30"), sale("d", 1, "2024-02-01")];
    const { speed } = report({ listings, sales });
    expect(speed.medianDays).toBe(10);
    expect(speed.byCategory).toEqual([
      { category: "ekran-karti", count: 2, medianDays: 17 },
      { category: "islemci", count: 1, medianDays: 10 },
    ]);
  });
});

describe("parseAmount", () => {
  it("reads whole lira amounts with or without thousands dots", () => {
    expect(parseAmount("8.000")).toBe(8000);
    expect(parseAmount("1.234.567")).toBe(1234567);
    expect(parseAmount(" 8000 ₺")).toBe(8000);
    expect(parseAmount("0")).toBe(0);
    expect(parseAmount("")).toBeNull();
  });

  it("refuses a dot that is not a thousands separator, rather than guessing", () => {
    expect(parseAmount("8.5")).toBeNaN();
    expect(parseAmount("8.50")).toBeNaN();
    expect(parseAmount("8,000")).toBeNaN();
    expect(parseAmount("sekiz")).toBeNaN();
  });
});

describe("profitCoverage", () => {
  it("says on how many sales a profit rests when not all have a cost", () => {
    expect(profitCoverage(3, 20)).toBe("3/20 satıştan");
    expect(profitCoverage(1, 1)).toBeNull();
    expect(profitCoverage(0, 5)).toBeNull();
  });
});
