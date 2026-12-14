import { describe, expect, it } from "vitest";
import vectors from "../../scripts/fixtures/model-keys.json";
import { modelKey, priceRange } from "./pricing";

describe("modelKey", () => {
  it.each(vectors as Array<[string, string | null]>)("%s → %s", (text, key) => {
    expect(modelKey(text)).toBe(key);
  });
});

describe("priceRange", () => {
  it("needs at least three prices, so a single deal never shows", () => {
    expect(priceRange([])).toBeNull();
    expect(priceRange([9000, 9500])).toBeNull();
  });
  it("gives the middle half, rounded to 250", () => {
    expect(priceRange([8000, 9000, 10000, 11000, 30000])).toEqual({ low: 9000, high: 11000, count: 5 });
    expect(priceRange([9120, 9480, 9910])).toEqual({ low: 9250, high: 9750, count: 3 });
  });
});
