import { describe, expect, it } from "vitest";
import { readAttributeFilters, writeAttributeFilters } from "./listing-filters";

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
