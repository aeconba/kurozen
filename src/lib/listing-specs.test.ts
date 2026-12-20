import { describe, expect, it } from "vitest";
import { displaySpecs, type SpecSource } from "./listing-specs";

const system = (over: Partial<SpecSource> = {}): SpecSource => ({
  category: "hazir-sistem",
  attributes: { cpuBrand: "AMD", cpuModel: "Ryzen 5 5600", gpuModel: "Zotac RTX 2060", ramGb: 16, storageGb: 1256, psuWatt: 650, caseForm: "Full Tower", monitorIncluded: false },
  specs: [
    { label: "Anakart", value: "Asus B550M-K" },
    { label: "Bellek", value: "16GB 4400MHz DDR5" },
    { label: "SSD", value: "256GB" },
    { label: "HDD", value: "1TB" },
    { label: "Kasa", value: "MAG FORGE 120A AIRFLOW B65" },
  ],
  ...over,
});

describe("displaySpecs", () => {
  it("says each thing once: the seller's own row takes the place of the template field it repeats", () => {
    expect(displaySpecs(system())).toEqual([
      { label: "İşlemci", value: "Ryzen 5 5600" },
      { label: "Ekran kartı", value: "Zotac RTX 2060" },
      { label: "Bellek", value: "16GB 4400MHz DDR5" },
      { label: "SSD", value: "256GB" },
      { label: "HDD", value: "1TB" },
      { label: "Güç", value: "650 W" },
      { label: "Kasa", value: "MAG FORGE 120A AIRFLOW B65 · Full Tower" },
      { label: "Monitör dahil", value: "Hayır" },
      { label: "Anakart", value: "Asus B550M-K" },
    ]);
  });

  it("leaves out 'no' answers when asked", () => {
    expect(displaySpecs(system(), { skipNo: true }).map((row) => row.label)).not.toContain("Monitör dahil");
  });

  it("keeps the template field when a row has the very same name", () => {
    const rows = displaySpecs(system({ specs: [{ label: "İşlemci", value: "AMD Ryzen 5 5600 6 çekirdek" }] }));
    expect(rows.filter((row) => row.label === "İşlemci")).toEqual([{ label: "İşlemci", value: "Ryzen 5 5600" }]);
  });

  it("keeps the processor maker when no model is given", () => {
    const rows = displaySpecs(system({ attributes: { cpuBrand: "Intel" }, specs: [] }));
    expect(rows).toEqual([{ label: "İşlemci markası", value: "Intel" }]);
  });

  it("puts a detailed power supply row in place of the bare wattage", () => {
    const rows = displaySpecs(system({ attributes: { psuWatt: 650 }, specs: [{ label: "Güç kaynağı", value: "650 W 80+ Bronze" }] }));
    expect(rows).toEqual([{ label: "Güç kaynağı", value: "650 W 80+ Bronze" }]);
  });

  it("drops a row whose value only repeats another's", () => {
    const rows = displaySpecs(system({ attributes: { psuWatt: 650 }, specs: [{ label: "PSU gücü", value: "650W" }] }));
    expect(rows).toEqual([{ label: "Güç", value: "650 W" }]);
  });

  it("does not repeat the case form when the case row already says it", () => {
    const rows = displaySpecs(system({ attributes: { caseForm: "Mid Tower" }, specs: [{ label: "Kasa", value: "Lian Li Lancool 216 Mid Tower" }] }));
    expect(rows).toEqual([{ label: "Kasa", value: "Lian Li Lancool 216 Mid Tower" }]);
  });

  it("keeps different rows that happen to share a value", () => {
    const rows = displaySpecs({ category: "telefon", attributes: {}, specs: [{ label: "Arka kamera", value: "12 MP" }, { label: "Ön kamera", value: "12 MP" }] });
    expect(rows).toHaveLength(2);
  });

  it("keeps every yes answer", () => {
    const rows = displaySpecs({ category: "mouse", attributes: { wireless: true, rgb: true }, specs: [] });
    expect(rows.map((row) => row.value)).toEqual(["Evet", "Evet"]);
  });

  it("keeps a free yes answer next to a yes field", () => {
    const rows = displaySpecs({ category: "mouse", attributes: { wireless: true }, specs: [{ label: "Kutusu", value: "Evet" }] });
    expect(rows).toHaveLength(2);
  });

  it("skips empty rows", () => {
    expect(displaySpecs(system({ attributes: {}, specs: [{ label: " ", value: "x" }, { label: "Renk", value: "" }] }))).toEqual([]);
  });
});
