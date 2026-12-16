import { describe, expect, it } from "vitest";
import { sitemapPaths } from "@/app/sitemap";
import { categories } from "./labels";
import { seoCategories } from "./seo-pages";

describe("sitemap", () => {
  it("leaves the demo page out of the live site and lists every landing page and the trade page", () => {
    const live = sitemapPaths(true);
    expect(live).not.toContain("/demo-hakkinda/");
    expect(sitemapPaths(false)).toContain("/demo-hakkinda/");
    expect(live).toContain("/takas/");
    expect(live).toContain("/blog/");
    expect(sitemapPaths(false)).not.toContain("/blog/");
    for (const page of seoCategories) expect(live).toContain(`/ikinci-el/${page.category}/`);
    expect(new Set(live).size).toBe(live.length);
  });
});

describe("seoCategories", () => {
  it("names only real categories, once each, with titles and descriptions that fit a search result", () => {
    const seen = seoCategories.map((page) => page.category);
    expect(new Set(seen).size).toBe(seen.length);
    for (const page of seoCategories) {
      expect(categories).toContain(page.category);
      expect(`${page.title} · Kurozen Gear`.length).toBeLessThanOrEqual(70);
      expect(page.description.length).toBeLessThanOrEqual(160);
      expect(page.description).toMatch(/Antalya/);
    }
  });
});
