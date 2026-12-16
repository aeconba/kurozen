import { describe, expect, it } from "vitest";
import { budgetPicks, matchCatalogPart, recentlySold, wizardLinkFor } from "./budget";
import type { Listing } from "./types";

let seq = 0;
const listing = (patch: Partial<Listing>): Listing => ({
  id: `l${++seq}`,
  title: "Test",
  category: "hazir-sistem",
  condition: "iyi",
  price: 20000,
  summary: "",
  description: "",
  specs: [],
  photos: [],
  status: "yayinda",
  featured: false,
  isSample: false,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  soldAt: null,
  ...patch,
});

describe("matchCatalogPart", () => {
  it("prefers the longest matching model (Ti over the plain card)", () => {
    expect(matchCatalogPart("gpu", "NVIDIA RTX 3060 Ti")?.name).toBe("GeForce RTX 3060 Ti");
    expect(matchCatalogPart("gpu", "rtx3060 12gb")?.name).toBe("GeForce RTX 3060 12GB");
    expect(matchCatalogPart("gpu", "Radeon RX 6600")?.name).toBe("Radeon RX 6600");
  });
  it("matches processors written in different ways", () => {
    expect(matchCatalogPart("cpu", "Ryzen 5 5600X")?.name).toBe("AMD Ryzen 5 5600X");
    expect(matchCatalogPart("cpu", "Ryzen 5 5600")?.name).toBe("AMD Ryzen 5 5600");
    expect(matchCatalogPart("cpu", "i5-12400F")?.name).toBe("Intel Core i5-12400F");
  });
  it("returns null for unknown or empty text", () => {
    expect(matchCatalogPart("gpu", "Bilinmeyen Kart 9000")).toBeNull();
    expect(matchCatalogPart("gpu", "")).toBeNull();
    expect(matchCatalogPart("cpu", undefined)).toBeNull();
  });
});

describe("budgetPicks", () => {
  const desktop = listing({ title: "Masaüstü 18k", price: 18000, attributes: { gpuModel: "GTX 1650" } });
  const gamer = listing({ title: "Oyun 19k", price: 19000, attributes: { gpuModel: "RTX 3060 Ti", cpuModel: "Ryzen 5 5600" } });
  const laptop = listing({ title: "Dizüstü 15k", category: "dizustu", price: 15000, attributes: { dedicatedGpu: false } });
  const over = listing({ title: "Biraz üstü", price: 22500 });
  const farOver = listing({ title: "Çok üstü", price: 40000 });
  const sold = listing({ title: "Satılmış", price: 10000, status: "satildi" });
  const part = listing({ title: "Ekran kartı", category: "ekran-karti", price: 9000 });
  const reserved = listing({ title: "Rezerve", price: 12000, status: "rezerve" });
  const all = [desktop, gamer, laptop, over, farOver, sold, part, reserved];

  it("lists only systems on sale within the budget, the most budget-filling first", () => {
    const picks = budgetPicks(all, { budget: 20000, kind: "hepsi", gaming: false });
    expect(picks.fits.map((item) => item.title)).toEqual(["Oyun 19k", "Masaüstü 18k", "Dizüstü 15k"]);
  });
  it("offers listings up to 15% over the budget separately", () => {
    const picks = budgetPicks(all, { budget: 20000, kind: "hepsi", gaming: false });
    expect(picks.stretch.map((item) => item.title)).toEqual(["Biraz üstü"]);
  });
  it("filters by kind", () => {
    expect(budgetPicks(all, { budget: 20000, kind: "dizustu", gaming: false }).fits.map((item) => item.title)).toEqual(["Dizüstü 15k"]);
    expect(budgetPicks(all, { budget: 20000, kind: "masaustu", gaming: false }).fits).toHaveLength(2);
  });
  it("for gaming ranks by graphics card class and puts machines without one last", () => {
    const cheapGamer = listing({ title: "Ucuz oyun", price: 16000, attributes: { gpuModel: "RTX 4070" } });
    const picks = budgetPicks([...all, cheapGamer], { budget: 20000, kind: "hepsi", gaming: true });
    expect(picks.fits.map((item) => item.title)).toEqual(["Ucuz oyun", "Oyun 19k", "Masaüstü 18k", "Dizüstü 15k"]);
  });
  it("returns nothing for a budget of zero or less", () => {
    expect(budgetPicks(all, { budget: 0, kind: "hepsi", gaming: false })).toEqual({ fits: [], stretch: [] });
  });
});

describe("wizardLinkFor", () => {
  it("opens the wizard when both processor and graphics card are known", () => {
    const item = listing({ attributes: { gpuModel: "RTX 3060 Ti", cpuModel: "Ryzen 5 5600" } });
    expect(wizardLinkFor(item)).toBe("/pc-toplama/?cpu=amd-ryzen-5-5600&gpu=geforce-rtx-3060-ti");
  });
  it("gives no link when either is unknown", () => {
    expect(wizardLinkFor(listing({ attributes: { gpuModel: "RTX 3060 Ti" } }))).toBeNull();
    expect(wizardLinkFor(listing({}))).toBeNull();
  });
});

describe("recentlySold", () => {
  it("lists sold listings, newest sale first, up to the limit", () => {
    const a = listing({ title: "A", status: "satildi", soldAt: "2026-12-10T10:00:00.000Z" });
    const b = listing({ title: "B", status: "satildi", soldAt: "2026-12-12T10:00:00.000Z" });
    const c = listing({ title: "C", status: "satildi", soldAt: null, updatedAt: "2026-12-11T10:00:00.000Z" });
    const onSale = listing({ title: "D" });
    expect(recentlySold([a, b, c, onSale], 10).map((item) => item.title)).toEqual(["B", "C", "A"]);
    expect(recentlySold([a, b, c, onSale], 2)).toHaveLength(2);
  });
  it("leaves out sample listings", () => {
    expect(recentlySold([listing({ status: "satildi", isSample: true })], 10)).toEqual([]);
  });
});
