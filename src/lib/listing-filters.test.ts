import { describe, expect, it } from "vitest";
import { fieldsFor } from "./attributes";
import { attributeChipLabel, readAttributeFilters, writeAttributeFilters } from "./listing-filters";

describe("readAttributeFilters", () => {
  it("keeps only the chosen categories' fields with valid values", () => {
    const params = new URLSearchParams("a.ramGb=8-&a.color=Siyah,Turuncu&a.touchscreen=1&a.socket=AM4&a.storageGb=abc");
    expect(readAttributeFilters(params, ["dizustu"])).toEqual({
      ramGb: { kind: "number", min: 8, max: null },
      touchscreen: { kind: "boolean" },
    });
  });

  it("drops options outside the list and empty filters", () => {
    expect(readAttributeFilters(new URLSearchParams("a.color=Siyah,Turuncu"), ["telefon"])).toEqual({ color: { kind: "select", values: ["Siyah"] } });
    expect(readAttributeFilters(new URLSearchParams("a.color=Turuncu&a.dualSim=0"), ["telefon"])).toEqual({});
    expect(readAttributeFilters(new URLSearchParams("a.ramGb=8"), [])).toEqual({});
  });

  it("reads open-ended and exact ranges", () => {
    expect(readAttributeFilters(new URLSearchParams("a.ramGb=-32"), ["dizustu"])).toEqual({ ramGb: { kind: "number", min: null, max: 32 } });
    expect(readAttributeFilters(new URLSearchParams("a.ramGb=16-16"), ["dizustu"])).toEqual({ ramGb: { kind: "number", min: 16, max: 16 } });
    expect(readAttributeFilters(new URLSearchParams("a.screenInch=15.6-"), ["dizustu"])).toEqual({ screenInch: { kind: "number", min: 15.6, max: null } });
    expect(readAttributeFilters(new URLSearchParams("a.ramGb=-"), ["dizustu"])).toEqual({});
  });
});

describe("writeAttributeFilters", () => {
  it("replaces the old a.* keys and round-trips", () => {
    const params = new URLSearchParams("kategori=dizustu&a.os=macOS");
    const filters = {
      ramGb: { kind: "number" as const, min: 8, max: null },
      resolution: { kind: "select" as const, values: ["Full HD (1920×1080)", "3K"] },
      touchscreen: { kind: "boolean" as const },
    };
    writeAttributeFilters(params, filters);
    expect(params.get("kategori")).toBe("dizustu");
    expect(params.has("a.os")).toBe(false);
    expect(params.get("a.ramGb")).toBe("8-");
    expect(readAttributeFilters(params, ["dizustu"])).toEqual(filters);
  });
});

describe("attributeChipLabel", () => {
  const field = (key: string) => [...fieldsFor(["telefon"]), ...fieldsFor(["dizustu"])].find((item) => item.key === key)!;
  it("names the field and the chosen values", () => {
    expect(attributeChipLabel(field("ramGb"), { kind: "number", min: 8, max: null })).toBe("RAM: en az 8 GB");
    expect(attributeChipLabel(field("ramGb"), { kind: "number", min: null, max: 32 })).toBe("RAM: en çok 32 GB");
    expect(attributeChipLabel(field("ramGb"), { kind: "number", min: 16, max: 16 })).toBe("RAM: 16 GB");
    expect(attributeChipLabel(field("ramGb"), { kind: "number", min: 8, max: 32 })).toBe("RAM: 8 GB – 32 GB");
    expect(attributeChipLabel(field("batteryHealth"), { kind: "number", min: 90, max: null })).toBe("Batarya sağlığı: en az %90");
    expect(attributeChipLabel(field("color"), { kind: "select", values: ["Siyah", "Beyaz"] })).toBe("Renk: Siyah, Beyaz");
    expect(attributeChipLabel(field("touchscreen"), { kind: "boolean" })).toBe("Dokunmatik ekran");
  });
});
