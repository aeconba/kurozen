import { describe, expect, it } from "vitest";
import { compatibility, recommendedPsu, type CompatPart } from "./compatibility";

const part = (id: string, category: CompatPart["category"], attributes?: CompatPart["attributes"]): CompatPart => ({ id, title: id, category, attributes });
const statusOf = (parts: CompatPart[], key: string) => compatibility(parts).filter((check) => check.key.startsWith(key)).map((check) => check.status);

describe("compatibility", () => {
  it("compares the processor and motherboard sockets", () => {
    expect(statusOf([part("c", "islemci", { socket: "AM4" }), part("m", "anakart", { socket: "AM4" })], "socket")).toEqual(["ok"]);
    expect(statusOf([part("c", "islemci", { socket: "AM4" }), part("m", "anakart", { socket: "AM5" })], "socket")).toEqual(["problem"]);
  });

  it("never calls missing or 'Diğer' data compatible", () => {
    expect(statusOf([part("c", "islemci"), part("m", "anakart", { socket: "AM5" })], "socket")).toEqual(["unknown"]);
    expect(statusOf([part("c", "islemci", { socket: "Diğer" }), part("m", "anakart", { socket: "Diğer" })], "socket")).toEqual(["unknown"]);
  });

  it("checks nothing when one side is missing", () => {
    expect(compatibility([part("c", "islemci", { socket: "AM4" })])).toEqual([]);
    expect(compatibility([])).toEqual([]);
  });

  it("checks every RAM kit against the motherboard", () => {
    const parts = [part("m", "anakart", { memoryType: "DDR5" }), part("r1", "ram", { memoryType: "DDR5" }), part("r2", "ram", { memoryType: "DDR4" })];
    expect(statusOf(parts, "memory")).toEqual(["ok", "problem"]);
  });

  it("compares the power supply with the card maker's recommendation", () => {
    const gpu = part("g", "ekran-karti", { gpuModel: "RTX 3070" });
    expect(statusOf([gpu, part("p", "guc-kaynagi", { psuWatt: 750 })], "power")).toEqual(["ok"]);
    expect(statusOf([gpu, part("p", "guc-kaynagi", { psuWatt: 550 })], "power")).toEqual(["problem"]);
    expect(compatibility([gpu, part("p", "guc-kaynagi", { psuWatt: 550 })])[0]?.detail).toMatch(/650 W/);
    expect(statusOf([part("g", "ekran-karti", { gpuModel: "RTX 5050" }), part("p", "guc-kaynagi", { psuWatt: 550 })], "power")).toEqual(["unknown"]);
    expect(statusOf([gpu, part("p", "guc-kaynagi")], "power")).toEqual(["unknown"]);
  });

  it("reads the card from the title when the model field is empty", () => {
    const gpu: CompatPart = { id: "g", title: "MSI RTX 4090 Suprim", category: "ekran-karti" };
    expect(statusOf([gpu, part("p", "guc-kaynagi", { psuWatt: 750 })], "power")).toEqual(["problem"]);
  });

  it("trusts the model field over a card the title only compares with", () => {
    const gpu: CompatPart = { id: "g", title: "Sapphire RX 6600 – RTX 3060 dengi", category: "ekran-karti", attributes: { gpuModel: "RX 6600" } };
    expect(statusOf([gpu, part("p", "guc-kaynagi", { psuWatt: 500 })], "power")).toEqual(["ok"]);
  });

  it("gives no figure for a name that covers cards with different power needs", () => {
    expect(statusOf([part("g", "ekran-karti", { gpuModel: "RTX 3050" }), part("p", "guc-kaynagi", { psuWatt: 450 })], "power")).toEqual(["unknown"]);
  });

  it("fits the motherboard into the case", () => {
    const board = (formFactor: string) => part("m", "anakart", { formFactor });
    const box = (caseForm: string) => part("k", "kasa", { caseForm });
    expect(statusOf([board("ATX"), box("Mid Tower")], "form")).toEqual(["ok"]);
    expect(statusOf([board("ATX"), box("Mini Tower (mATX)")], "form")).toEqual(["problem"]);
    expect(statusOf([board("Micro-ATX"), box("Mini-ITX")], "form")).toEqual(["problem"]);
    expect(statusOf([board("E-ATX"), box("Mid Tower")], "form")).toEqual(["unknown"]);
    expect(statusOf([board("E-ATX"), box("Full Tower")], "form")).toEqual(["ok"]);
  });

  it("matches the cooler to the processor socket", () => {
    const cpu = (socket: string) => part("c", "islemci", { socket });
    expect(statusOf([cpu("AM5"), part("s", "sogutma", { amdSupport: true })], "cooler")).toEqual(["ok"]);
    expect(statusOf([cpu("LGA1700"), part("s", "sogutma", { intelSupport: false })], "cooler")).toEqual(["problem"]);
    expect(statusOf([cpu("LGA1200"), part("s", "sogutma", { intelSupport: true })], "cooler")).toEqual(["unknown"]);
    expect(statusOf([cpu("AM4"), part("s", "sogutma")], "cooler")).toEqual(["unknown"]);
  });
});

describe("recommendedPsu", () => {
  it("knows the published figures for common cards and nothing else", () => {
    expect(recommendedPsu("RTX 3060")).toBe(550);
    expect(recommendedPsu("RX 6700 XT")).toBe(650);
    expect(recommendedPsu("RTX 4090")).toBe(850);
    expect(recommendedPsu("RTX 3060 Laptop GPU")).toBeNull();
    expect(recommendedPsu("bilinmiyor")).toBeNull();
  });
});
