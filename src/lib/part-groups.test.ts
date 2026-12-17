import { describe, expect, it } from "vitest";
import { builtInParts, type PcPart } from "./pc-catalog";
import { groupParts, partGroup } from "./part-groups";

const find = (name: string): PcPart => {
  const part = builtInParts.find((item) => item.name === name);
  if (!part) throw new Error(`katalogda yok: ${name}`);
  return part;
};

describe("part groups", () => {
  it("groups processors by series", () => {
    expect(partGroup(find("AMD Ryzen 7 7800X3D")).label).toBe("Ryzen 7000 Serisi");
    expect(partGroup(find("AMD Ryzen 5 5600")).label).toBe("Ryzen 5000 Serisi");
    expect(partGroup(find("Intel Core i5-12400F")).label).toBe("Intel Core 12. Nesil");
    expect(partGroup(find("Intel Core Ultra 7 265K")).label).toBe("Intel Core Ultra 200S");
  });

  it("groups graphics cards by series", () => {
    expect(partGroup(find("GeForce RTX 4060")).label).toBe("GeForce RTX 40 Serisi");
    expect(partGroup(find("GeForce GTX 1660 Super")).label).toBe("GeForce GTX 16 Serisi");
    expect(partGroup(find("GeForce GTX 1080 Ti")).label).toBe("GeForce GTX 10 Serisi");
    expect(partGroup(find("Radeon RX 7800 XT")).label).toBe("Radeon RX 7000 Serisi");
    expect(partGroup(find("Radeon RX 580 8GB")).label).toBe("Radeon RX 500 Serisi");
    expect(partGroup(find("Intel Arc B580")).label).toBe("Intel Arc B Serisi");
  });

  it("groups the other parts by what decides the fit", () => {
    expect(partGroup(find("MSI PRO B650M-A WiFi")).label).toBe("AM5 · B650");
    expect(partGroup(find("Corsair Vengeance LPX 16GB (2x8GB) DDR4-3200")).label).toBe("DDR4 · 16 GB");
    expect(partGroup(find("Samsung 990 Pro 1TB")).label).toBe("NVMe Gen4");
    expect(partGroup(find("Corsair RM750e")).label).toBe("700–750 W");
    expect(partGroup(find("NZXT H5 Flow")).label).toBe("Mid Tower");
    expect(partGroup(find("NZXT Kraken 360")).label).toBe("Sıvı (AIO) · 360 mm");
    expect(partGroup(find("Deepcool AK400")).label).toBe("Hava");
  });

  it("puts newer series first and keeps every part in exactly one group", () => {
    const gpus = builtInParts.filter((part) => part.slot === "gpu");
    const groups = groupParts(gpus);
    expect(groups[0]?.label).toBe("GeForce RTX 50 Serisi");
    expect(groups.reduce((sum, group) => sum + group.parts.length, 0)).toBe(gpus.length);
    const cpus = groupParts(builtInParts.filter((part) => part.slot === "cpu"));
    expect(cpus.map((group) => group.label).indexOf("Ryzen 9000 Serisi")).toBeLessThan(cpus.map((group) => group.label).indexOf("Ryzen 5000 Serisi"));
  });

  it("orders processors and graphics cards by performance inside a group", () => {
    const rtx40 = groupParts(builtInParts.filter((part) => part.slot === "gpu")).find((group) => group.label === "GeForce RTX 40 Serisi");
    expect(rtx40?.parts[0]?.name).toBe("GeForce RTX 4090");
  });

  it("gives store-added parts a group too", () => {
    const custom: PcPart = { slot: "gpu", id: "x", name: "Özel Kart 9000", brand: "Diğer", vram: 8, power: 150, perf: 100, custom: true };
    expect(partGroup(custom).label).toBe("Diğer Ekran Kartları");
  });
});
