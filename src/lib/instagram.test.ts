import { describe, expect, it } from "vitest";
import { carouselSlides, caption, defaultTemplate, FORMATS, hashtags, keyFacts, reportCounts, statusBand, TEMPLATES, templateOff } from "./instagram";
import type { Listing } from "./types";

const now = new Date("2026-12-17T10:00:00.000Z");

const card = (patch: Partial<Listing> = {}): Listing => ({
  id: "ilan-1",
  title: "MSI RTX 3060 Ti Gaming X 8 GB",
  category: "ekran-karti",
  condition: "cok-iyi",
  price: 9500,
  summary: "Temiz kart.",
  description: "",
  specs: [
    { label: "Kart gücü", value: "200 W" },
    { label: "Bellek", value: "tekrar" },
  ],
  photos: [
    { kind: "url", src: "/a.webp", alt: "a" },
    { kind: "url", src: "/b.webp", alt: "b" },
  ],
  status: "yayinda",
  featured: false,
  brand: "MSI",
  attributes: { gpuBrand: "NVIDIA", gpuModel: "GeForce RTX 3060 Ti", vramGb: 8, mined: false },
  kzWarrantyDays: 30,
  isSample: false,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  soldAt: null,
  ...patch,
});

describe("formats", () => {
  it("covers story, portrait post and square at Instagram's sizes", () => {
    expect(FORMATS.hikaye).toMatchObject({ width: 1080, height: 1920 });
    expect(FORMATS.gonderi).toMatchObject({ width: 1080, height: 1350 });
    expect(FORMATS.kare).toMatchObject({ width: 1080, height: 1080 });
  });
});

describe("keyFacts", () => {
  it("leads with the category details, skips chip makers and 'no' answers, then adds spec rows not already named", () => {
    expect(keyFacts(card(), 10)).toEqual([
      { label: "Ekran kartı", value: "GeForce RTX 3060 Ti" },
      { label: "Bellek", value: "8 GB" },
      { label: "Kart gücü", value: "200 W" },
    ]);
    expect(keyFacts(card(), 2)).toHaveLength(2);
  });
});

describe("statusBand and templateOff", () => {
  it("marks reserved and sold listings", () => {
    expect(statusBand(card())).toBeNull();
    expect(statusBand(card({ status: "rezerve" }))).toBe("REZERVE");
    expect(statusBand(card({ status: "satildi" }))).toBe("SATILDI");
  });

  it("offers the campaign template only after a recent price drop", () => {
    expect(templateOff(card(), "kampanya", now)).toMatch(/fiyat/i);
    expect(templateOff(card({ previousPrice: 10500, priceDroppedAt: "2026-12-15T10:00:00.000Z" }), "kampanya", now)).toBeNull();
    expect(templateOff(card(), "vitrin", now)).toBeNull();
  });

  it("names the price-drop template plainly", () => {
    expect(TEMPLATES.kampanya.label).toBe("Fiyat düştü");
    expect(TEMPLATES.satildi.label).toBe("Satıldı");
  });

  it("offers the sold template only for a sold listing, and no price-drop post for it", () => {
    const dropped = { previousPrice: 10500, priceDroppedAt: "2026-12-15T10:00:00.000Z" };
    expect(templateOff(card(), "satildi", now)).toMatch(/satılan/i);
    expect(templateOff(card({ status: "rezerve" }), "satildi", now)).toMatch(/satılan/i);
    expect(templateOff(card({ status: "satildi" }), "satildi", now)).toBeNull();
    expect(templateOff(card({ status: "satildi", ...dropped }), "kampanya", now)).toMatch(/satılan/i);
  });

  it("opens on the template that fits: sold, then a recent price drop, then the showcase", () => {
    const dropped = { previousPrice: 10500, priceDroppedAt: "2026-12-15T10:00:00.000Z" };
    expect(defaultTemplate(card({ status: "satildi", ...dropped }), now)).toBe("satildi");
    expect(defaultTemplate(card(dropped), now)).toBe("kampanya");
    expect(defaultTemplate(card(), now)).toBe("vitrin");
  });
});

describe("carouselSlides", () => {
  it("adds the report and photo slides only when there is something to show", () => {
    expect(carouselSlides(card({ photos: [card().photos[0]!] }))).toEqual(["kapak", "teknik", "iletisim"]);
    const inspection = { checkedAt: "2026-12-10", checkedBy: "Kurozen Gear", items: [{ id: "s", label: "Stres testi", result: "ok" as const }], photos: [] };
    expect(carouselSlides(card({ inspection }))).toEqual(["kapak", "teknik", "rapor", "fotograflar", "iletisim"]);
  });
});

describe("reportCounts", () => {
  it("counts results", () => {
    const items = [
      { id: "a", label: "A", result: "ok" as const },
      { id: "b", label: "B", result: "ok" as const },
      { id: "c", label: "C", result: "note" as const },
    ];
    expect(reportCounts({ checkedAt: "2026-12-10", checkedBy: "K", items, photos: [] })).toEqual({ total: 3, ok: 2, note: 1, fail: 0 });
  });
});

describe("hashtags", () => {
  it("uses the shop, the area, the category, the brand and the model", () => {
    const tags = hashtags(card());
    expect(tags.slice(0, 2)).toEqual(["#kurozengear", "#antalya"]);
    expect(tags).toContain("#ekrankartı");
    expect(tags).toContain("#msi");
    expect(tags).toContain("#rtx3060ti");
    expect(new Set(tags).size).toBe(tags.length);
    expect(tags.length).toBeLessThanOrEqual(15);
  });
});

describe("caption", () => {
  it("writes title, price, facts, warranty, area, link and tags without a slogan", () => {
    const text = caption(card(), "https://kurozen.tr/ilan/?id=ilan-1", now);
    expect(text.split("\n")[0]).toBe("MSI RTX 3060 Ti Gaming X 8 GB");
    expect(text).toContain("9.500");
    expect(text).toContain("Ekran kartı: GeForce RTX 3060 Ti");
    expect(text).toContain("1 ay Kurozen garantisi");
    expect(text).toContain("Antalya · elden teslim");
    expect(text).not.toContain("Yalnızca Antalya içi");
    expect(text).toContain("https://kurozen.tr/ilan/?id=ilan-1");
    expect(text).toContain("#kurozengear");
    expect(text).not.toMatch(/Rule the dark/i);
  });

  it("says when the price dropped, or when the item is reserved or sold", () => {
    const dropped = caption(card({ previousPrice: 10500, priceDroppedAt: "2026-12-15T10:00:00.000Z" }), "u", now);
    expect(dropped).toMatch(/Fiyat düştü: ₺?10\.500 → ₺?9\.500/);
    expect(caption(card({ status: "satildi" }), "u", now).split("\n")[0]).toBe("SATILDI · MSI RTX 3060 Ti Gaming X 8 GB");
    expect(caption(card({ status: "satildi", previousPrice: 10500, priceDroppedAt: "2026-12-15T10:00:00.000Z" }), "u", now)).not.toContain("Fiyat düştü");
    expect(caption(card({ status: "rezerve" }), "u", now).split("\n")[0]).toBe("REZERVE · MSI RTX 3060 Ti Gaming X 8 GB");
  });
});
