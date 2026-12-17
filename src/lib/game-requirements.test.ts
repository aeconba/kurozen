import { describe, expect, it } from "vitest";
import { cleanRequirements, defaultRequirements, requirementsFor, SPEC_FIELDS } from "./game-requirements";
import { games } from "./pc-wizard";

describe("defaultRequirements", () => {
  it("has an entry with an official https source for every game", () => {
    for (const game of games) {
      const entry = defaultRequirements[game.key];
      if (!entry) throw new Error(`${game.key} eksik`);
      expect(entry.source.url.startsWith("https://"), game.key).toBe(true);
      expect(entry.checked).toMatch(/^\d{4}-\d{2}$/);
    }
  });

  it("keeps the figures checked against the publishers", () => {
    expect(defaultRequirements.eldenring?.min?.gpu).toBe("NVIDIA GeForce GTX 1060 3 GB / AMD Radeon RX 580 4 GB");
    expect(defaultRequirements.eldenring?.rec?.ram).toBe("16 GB");
    expect(defaultRequirements.cs2?.rec).toBeUndefined();
  });
});

describe("requirementsFor", () => {
  it("returns the built-in entry when the panel has no override", () => {
    expect(requirementsFor("bg3", {})).toBe(defaultRequirements.bg3);
  });

  it("lets the panel's entry replace the built-in one entirely", () => {
    const override = { min: { cpu: "Yeni işlemci" }, source: { label: "Steam", url: "https://store.steampowered.com/app/1" }, checked: "2027-01" };
    expect(requirementsFor("bg3", { bg3: override })).toEqual(override);
  });

  it("returns null for an unknown game", () => {
    expect(requirementsFor("yok", {})).toBeNull();
  });
});

describe("cleanRequirements", () => {
  it("trims fields, drops empty ones and empty tiers", () => {
    const result = cleanRequirements({
      min: { cpu: "  i5-8400 ", gpu: "", ram: "8 GB" },
      rec: { os: " " },
      note: "",
      source: { label: "Steam", url: "https://store.steampowered.com/app/1" },
      checked: "2026-12",
    });
    expect(result).toEqual({ min: { cpu: "i5-8400", ram: "8 GB" }, source: { label: "Steam", url: "https://store.steampowered.com/app/1" }, checked: "2026-12" });
  });

  it("refuses a source that is not https", () => {
    expect(() => cleanRequirements({ source: { label: "x", url: "javascript:alert(1)" }, checked: "2026-12" })).toThrow();
    expect(() => cleanRequirements({ source: { label: "x", url: "http://example.com" }, checked: "2026-12" })).toThrow();
  });

  it("refuses overlong fields and a malformed date", () => {
    expect(() => cleanRequirements({ min: { cpu: "x".repeat(201) }, source: { label: "x", url: "https://a.b" }, checked: "2026-12" })).toThrow();
    expect(() => cleanRequirements({ source: { label: "x", url: "https://a.b" }, checked: "dün" })).toThrow();
  });

  it("knows the five spec fields in display order", () => {
    expect(SPEC_FIELDS.map((field) => field.key)).toEqual(["os", "cpu", "gpu", "ram", "storage"]);
  });
});
