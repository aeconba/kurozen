import { beforeEach, describe, expect, it } from "vitest";
import { forgetFavoritePrice, readFavoritePrices, rememberFavoritePrice } from "./browser-lists";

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
