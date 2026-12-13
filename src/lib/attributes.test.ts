import { describe, expect, it } from "vitest";
import {
  attributeErrors,
  attributeSearchText,
  cleanAttributes,
  fieldsFor,
  formatAttribute,
  fromAttributeDraft,
  templates,
  toAttributeDraft,
  type AttributeField,
} from "./attributes";
import { categories } from "./labels";
import type { Listing } from "./types";

const field = (key: string): AttributeField => {
  const found = Object.values(templates).flat().find((item) => item.key === key);
  if (!found) throw new Error(`alan yok: ${key}`);
  return found;
};

describe("templates", () => {
  it("has a template for every category, with every key defined", () => {
    expect(Object.keys(templates).sort()).toEqual([...categories].sort());
    for (const category of categories) expect(templates[category].length).toBeGreaterThan(0);
  });

  it("gives numbers bounds and selects options", () => {
    for (const item of Object.values(templates).flat()) {
      if (item.type === "number") expect(typeof item.min === "number" && typeof item.max === "number" && item.min < item.max).toBe(true);
      if (item.type === "select") expect(item.options?.length).toBeGreaterThan(1);
    }
  });
});

describe("fieldsFor", () => {
  it("lists one category's fields in its own order", () => {
    expect(fieldsFor(["telefon"]).map((item) => item.key)).toEqual([
      "model", "storageGb", "ramGb", "color", "batteryHealth", "imeiStatus", "partsReplaced", "screenCondition", "biometricsOk", "dualSim", "has5g",
    ]);
  });

  it("keeps only the fields every chosen category has", () => {
    expect(fieldsFor(["telefon", "tablet"]).map((item) => item.key)).toEqual(["model", "storageGb", "color", "batteryHealth"]);
    expect(fieldsFor([])).toEqual([]);
  });
});

describe("cleanAttributes / attributeErrors", () => {
  it("drops keys outside the template and empty values, turns numbers into numbers", () => {
    expect(cleanAttributes("dizustu", { ramGb: "16", socket: "AM4", color: "", touchscreen: false })).toEqual({ ramGb: 16, touchscreen: false });
    expect(cleanAttributes("dizustu", null)).toEqual({});
    expect(cleanAttributes("dizustu", { ramGb: "çok" })).toEqual({ ramGb: "çok" });
  });

  it("reports values outside the options, out of bounds or of the wrong type", () => {
    expect(attributeErrors("telefon", { color: "Turuncu", batteryHealth: 140 })).toEqual({ color: expect.any(String), batteryHealth: expect.any(String) });
    expect(attributeErrors("telefon", { color: "Siyah", batteryHealth: 91, dualSim: true, model: "iPhone 13" })).toEqual({});
    expect(attributeErrors("dizustu", { ramGb: "çok" })).toEqual({ ramGb: expect.any(String) });
    expect(attributeErrors("dizustu", { screenInch: 15.6 })).toEqual({});
    expect(attributeErrors("dizustu", { ramGb: 15.5 })).toEqual({ ramGb: expect.any(String) });
  });
});

describe("formatAttribute", () => {
  it("writes values with their unit, Turkish style", () => {
    expect(formatAttribute(field("ramGb"), 16)).toBe("16 GB");
    expect(formatAttribute(field("batteryHealth"), 90)).toBe("%90");
    expect(formatAttribute(field("screenInch"), 15.6)).toBe("15,6 inç");
    expect(formatAttribute(field("dualSim"), true)).toBe("Evet");
    expect(formatAttribute(field("dualSim"), false)).toBe("Hayır");
    expect(formatAttribute(field("color"), "Siyah")).toBe("Siyah");
  });
});

it("puts text and select values into the search text", () => {
  const listing = { category: "dizustu", attributes: { cpuModel: "Ryzen 7 5800H", os: "Windows 11", ramGb: 16 } } as unknown as Listing;
  expect(attributeSearchText(listing)).toContain("Ryzen 7 5800H");
  expect(attributeSearchText(listing)).toContain("Windows 11");
  expect(attributeSearchText(listing)).not.toContain("16");
});

describe("attribute drafts (editor form)", () => {
  it("turns saved values into form text and back", () => {
    const draft = toAttributeDraft({ batteryHealth: 86, partsReplaced: false, dualSim: true, color: "Siyah", screenInch: 6.1 });
    expect(draft).toEqual({ batteryHealth: "86", partsReplaced: "hayir", dualSim: "evet", color: "Siyah", screenInch: "6,1" });
    expect(fromAttributeDraft("telefon", { ...draft, batteryHealth: " 91 ", model: "", has5g: "" })).toEqual({
      batteryHealth: 91,
      partsReplaced: false,
      dualSim: true,
      color: "Siyah",
    });
  });

  it("keeps a mistyped number so the form can point at it", () => {
    const attrs = fromAttributeDraft("telefon", { batteryHealth: "çok iyi" });
    expect(attributeErrors("telefon", attrs)).toEqual({ batteryHealth: "Bir sayı yaz." });
  });
});
