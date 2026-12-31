import { describe, expect, it } from "vitest";
import { coverBrand, newsPath, newsTagLabel, newsTags, sourceHost } from "./news";

describe("newsPath", () => {
  it("builds the address the host serves the news page at", () => {
    expect(newsPath("rtx-5090-haberi")).toBe("/haberler/rtx-5090-haberi/");
  });
});

describe("newsTags", () => {
  it("has the twelve tags the server accepts, with Turkish labels", () => {
    expect(Object.keys(newsTags)).toEqual([
      "ekran-karti",
      "islemci",
      "anakart",
      "ram",
      "depolama",
      "guc-kaynagi",
      "monitor",
      "dizustu",
      "cevre-birimi",
      "konsol",
      "yazilim",
      "genel",
    ]);
    expect(newsTags["ekran-karti"]).toBe("Ekran Kartı");
    expect(newsTags["guc-kaynagi"]).toBe("Güç Kaynağı");
  });

  it("labels an unknown tag as Genel", () => {
    expect(newsTagLabel("uzay")).toBe("Genel");
  });
});

describe("coverBrand", () => {
  it("puts the first brand on the cover", () => {
    expect(coverBrand({ brands: ["AMD", "Intel"], tags: ["islemci"] })).toBe("AMD");
  });

  it("falls back to the tag label when no brand is named", () => {
    expect(coverBrand({ brands: [], tags: ["ekran-karti"] })).toBe("Ekran Kartı");
  });
});

describe("sourceHost", () => {
  it("shows the source site without www", () => {
    expect(sourceHost("https://www.example.com/haber/1")).toBe("example.com");
  });

  it("keeps an unreadable address out of the page", () => {
    expect(sourceHost("not a url")).toBe("");
  });
});
