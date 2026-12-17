import { beforeEach, describe, expect, it } from "vitest";
import {
  clearBundle,
  readBundleList,
  removeFromBundle,
  toggleBundle,
  clearCompare,
  compareRows,
  forgetFavoritePrice,
  MAX_COMPARE,
  MAX_RECENT,
  readCompareList,
  readFavoritePrices,
  readRecentlyViewed,
  rememberFavoritePrice,
  rememberViewed,
  toggleCompare,
} from "./browser-lists";
import type { Listing } from "./types";

describe("favorite prices", () => {
  beforeEach(() => localStorage.clear());

  it("remembers the price a listing had when it was added", () => {
    rememberFavoritePrice("a", 10000);
    rememberFavoritePrice("b", 500);
    expect(readFavoritePrices()).toEqual({ a: 10000, b: 500 });
    forgetFavoritePrice("a");
    expect(readFavoritePrices()).toEqual({ b: 500 });
  });

  it("treats broken storage as empty", () => {
    localStorage.setItem("kurozen:favori-fiyat", "{bozuk");
    expect(readFavoritePrices()).toEqual({});
    localStorage.setItem("kurozen:favori-fiyat", JSON.stringify({ a: "çok", b: -5, c: 700 }));
    expect(readFavoritePrices()).toEqual({ c: 700 });
  });
});

describe("recently viewed", () => {
  it("keeps the newest 8, without repeats", () => {
    expect(MAX_RECENT).toBe(8);
    for (const id of ["1", "2", "3", "4", "5", "6", "7", "8", "9"]) rememberViewed(id);
    rememberViewed("5");
    expect(readRecentlyViewed()).toEqual(["5", "9", "8", "7", "6", "4", "3", "2"]);
  });
});

describe("bundle list (Birlikte al)", () => {
  beforeEach(() => clearBundle());

  it("holds at most 5 listings, in the order added", () => {
    expect(["a", "b", "c", "d", "e", "f"].map(toggleBundle)).toEqual(["added", "added", "added", "added", "added", "full"]);
    expect(toggleBundle("b")).toBe("removed");
    removeFromBundle(["d"]);
    expect(readBundleList()).toEqual(["a", "c", "e"]);
  });
});

describe("compare list", () => {
  beforeEach(() => clearCompare());

  it("holds at most 3 listings", () => {
    expect(MAX_COMPARE).toBe(3);
    expect([toggleCompare("a"), toggleCompare("b"), toggleCompare("c"), toggleCompare("d")]).toEqual(["added", "added", "added", "full"]);
    expect(toggleCompare("b")).toBe("removed");
    expect(readCompareList()).toEqual(["a", "c"]);
  });

  const phone = (patch: Partial<Listing>): Listing => ({
    id: "t",
    title: "Telefon",
    category: "telefon",
    condition: "iyi",
    price: 20000,
    summary: "",
    description: "",
    specs: [],
    photos: [],
    status: "yayinda",
    featured: false,
    isSample: false,
    createdAt: "",
    updatedAt: "",
    soldAt: null,
    ...patch,
  });

  it("lines up the details and marks the rows that differ", () => {
    const rows = compareRows([phone({ price: 20000, attributes: { storageGb: 128 } }), phone({ price: 20000, attributes: {} })]);
    expect(rows.map((row) => row.label).slice(0, 4)).toEqual(["Fiyat", "Kondisyon", "Marka", "Kategori"]);
    expect(rows.find((row) => row.label === "Fiyat")).toMatchObject({ differs: false });
    expect(rows.find((row) => row.label === "Depolama")).toMatchObject({ values: ["128 GB", "—"], differs: true });
    expect(rows.find((row) => row.label === "Renk")).toBeUndefined();
    expect(rows.slice(-3).map((row) => row.label)).toEqual(["Kutu", "Fatura", "Garanti"]);
  });

  it("joins the details of different categories", () => {
    const laptop = phone({ id: "l", category: "dizustu", attributes: { ramGb: 16 } });
    const rows = compareRows([phone({ attributes: { batteryHealth: 90 } }), laptop]);
    expect(rows.find((row) => row.label === "Batarya sağlığı")).toMatchObject({ values: ["%90", "—"] });
    expect(rows.find((row) => row.label === "RAM")).toMatchObject({ values: ["—", "16 GB"] });
  });
});
