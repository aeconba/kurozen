import { describe, expect, it } from "vitest";
import { categories } from "./labels";
import { DEFAULT_WARRANTY_DAYS, hasReport, inspectionTemplate, itemId, warrantyLabel } from "./inspection";

describe("inspection templates", () => {
  it("offers a non-empty list without repeats for every category", () => {
    for (const category of categories) {
      const labels = inspectionTemplate(category);
      expect(labels.length, category).toBeGreaterThan(0);
      expect(new Set(labels).size, category).toBe(labels.length);
    }
  });

  it("makes ids the server accepts", () => {
    expect(itemId("Stres testi (30 dk)", [])).toBe("stres-testi-30-dk");
    expect(itemId("Şarj ve güç", [])).toBe("sarj-ve-guc");
    expect(itemId("Stres testi", ["stres-testi"])).toBe("stres-testi-2");
    expect(itemId("!!!", [])).toMatch(/^[a-z0-9-]{1,40}$/);
    expect(itemId("x".repeat(80), [])).toHaveLength(40);
  });
});

describe("warranty", () => {
  it("names the Kurozen warranty", () => {
    expect(DEFAULT_WARRANTY_DAYS).toBe(30);
    expect(warrantyLabel(30)).toBe("1 ay Kurozen garantisi");
    expect(warrantyLabel(60)).toBe("2 ay Kurozen garantisi");
    expect(warrantyLabel(14)).toBe("14 gün Kurozen garantisi");
    expect(warrantyLabel(0)).toBeNull();
    expect(warrantyLabel(undefined)).toBeNull();
  });
});

describe("hasReport", () => {
  it("needs at least one item", () => {
    expect(hasReport({})).toBe(false);
    expect(hasReport({ inspection: { checkedAt: "2026-12-01", checkedBy: "A", items: [], photos: [] } })).toBe(false);
    expect(
      hasReport({ inspection: { checkedAt: "2026-12-01", checkedBy: "A", items: [{ id: "a", label: "A", result: "ok" }], photos: [] } }),
    ).toBe(true);
  });
});
