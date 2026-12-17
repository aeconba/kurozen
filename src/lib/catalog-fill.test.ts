import { describe, expect, it } from "vitest";
import { applyPlan, detectParts, planChanges, planFromBuild, planFromPart, storageGb, wizardSelection, type FillTarget } from "./catalog-fill";
import { builtInParts, partId, type PcPart } from "./pc-catalog";
import { fromAttributeDraft, attributeErrors } from "./attributes";
import { resolveSelection } from "./pc-wizard";

const part = (name: string): PcPart => {
  const found = builtInParts.find((item) => item.id === partId(name));
  if (!found) throw new Error(`missing ${name}`);
  return found;
};

const empty: FillTarget = { title: "", category: "hazir-sistem", brand: "", summary: "", description: "", attributes: {}, specs: [{ label: "", value: "" }] };

describe("planFromPart", () => {
  it("maps a graphics card to its category, template fields and spec rows", () => {
    const plan = planFromPart(part("GeForce RTX 3060 12GB"));
    expect(plan.category).toBe("ekran-karti");
    expect(plan.title).toBe("GeForce RTX 3060 12GB");
    expect(plan.attributes).toEqual({ gpuBrand: "NVIDIA", gpuModel: "GeForce RTX 3060 12GB", vramGb: "12" });
    expect(plan.specs).toEqual([{ label: "Kart gücü", value: "170 W" }]);
    expect(plan.manual).toEqual(["Bellek tipi", "Güç bağlantısı", "Uzunluk", "Madencilikte kullanıldı (sahibi bildirir)"]);
    expect(plan.brandHint).toMatch(/MSI|ASUS/);
  });

  it("adds the memory size to a card title that does not carry it", () => {
    expect(planFromPart(part("GeForce RTX 3060 Ti")).title).toBe("GeForce RTX 3060 Ti 8 GB");
  });

  it("maps a processor with socket, cores, generation and built-in graphics", () => {
    const plan = planFromPart(part("AMD Ryzen 5 5600"));
    expect(plan.category).toBe("islemci");
    expect(plan.brand).toBe("AMD");
    expect(plan.attributes).toMatchObject({ cpuBrand: "AMD", cpuModel: "AMD Ryzen 5 5600", socket: "AM4", cores: "6", threads: "12", cpuGeneration: "Ryzen 5000", igpu: "hayir" });
    expect(plan.manual).toEqual(["Paket"]);
    expect(plan.specs.map((spec) => spec.label)).toEqual(["En yüksek hız", "Bellek desteği", "Güç sınırı"]);
    expect(planFromPart(part("Intel Core i5-12400")).attributes).toMatchObject({ cpuGeneration: "12. Nesil", igpu: "evet" });
  });

  it("maps boards, memory, drives, power supplies, cases and coolers onto values the templates accept", () => {
    const slots = ["MSI PRO B650M-A WiFi", "Kingston Fury Beast 16GB (2x8GB) DDR4-3200", "Samsung 990 Pro 2TB", "Corsair RM750e", "Corsair 4000D Airflow", "Arctic Liquid Freezer III 360"];
    for (const name of slots) {
      const plan = planFromPart(part(name));
      expect(attributeErrors(plan.category, fromAttributeDraft(plan.category, plan.attributes)), name).toEqual({});
    }
    expect(planFromPart(part("MSI PRO B650M-A WiFi")).attributes).toMatchObject({ socket: "AM5", chipset: "B650", formFactor: "Micro-ATX", memoryType: "DDR5", wifi: "evet" });
    expect(planFromPart(part("Kingston Fury Beast 16GB (2x8GB) DDR4-3200")).attributes).toMatchObject({ ramGb: "16", modules: "2", memoryType: "DDR4", speedMhz: "3200" });
    expect(planFromPart(part("Samsung 990 Pro 2TB")).attributes).toMatchObject({ driveType: "NVMe SSD", storageGb: "2048" });
    expect(planFromPart(part("Corsair RM750e")).attributes).toEqual({ psuWatt: "750", psuRating: "80+ Gold", modular: "Tam modüler" });
    expect(planFromPart(part("Arctic Liquid Freezer III 360")).attributes).toMatchObject({ coolerType: "Sıvı (AIO)", radiatorMm: "360", amdSupport: "evet", intelSupport: "evet" });
  });

  it("keeps the summary within the 160-character limit", () => {
    for (const item of builtInParts) expect(planFromPart(item).summary.length, item.name).toBeLessThanOrEqual(160);
  });
});

describe("storageGb", () => {
  it("lists decimal terabytes on the filter's binary steps", () => {
    expect([250, 500, 1000, 2000, 4000, 480].map(storageGb)).toEqual([256, 512, 1024, 2048, 4096, 480]);
  });
});

describe("planFromBuild", () => {
  const build = resolveSelection(
    {
      cpu: partId("AMD Ryzen 5 5600"),
      board: partId("MSI MAG B550 Tomahawk"),
      ram: partId("Kingston Fury Beast 16GB (2x8GB) DDR4-3200"),
      gpu: partId("GeForce RTX 3060 12GB"),
      storage: partId("Crucial P3 Plus 1TB"),
      psu: partId("Corsair CX650"),
      case: partId("Corsair 4000D Airflow"),
    },
    builtInParts,
  );

  it("fills a ready system with a title, template fields, one spec row per part and checks", () => {
    const plan = planFromBuild(build)!;
    expect(plan.category).toBe("hazir-sistem");
    expect(plan.title).toBe("Ryzen 5 5600 + RTX 3060 12GB Sistem");
    expect(plan.attributes).toEqual({ cpuBrand: "AMD", cpuModel: "AMD Ryzen 5 5600", gpuModel: "GeForce RTX 3060 12GB", ramGb: "16", storageGb: "1024", psuWatt: "650", caseForm: "Mid Tower" });
    expect(plan.specs.map((spec) => spec.label)).toEqual(["Anakart", "Bellek (RAM)", "Depolama birimi", "Güç kaynağı", "Kasa"]);
    expect(plan.manual).toEqual(["Monitör dahil"]);
    expect(plan.checks?.some((check) => check.status === "problem")).toBe(false);
    expect(plan.description).toMatch(/Counter-Strike 2: ~\d+ FPS/);
    expect(plan.description).toMatch(/tahmin/);
  });

  it("names the built-in graphics when there is no card, and needs a processor", () => {
    const igpu = planFromBuild(resolveSelection({ cpu: partId("AMD Ryzen 5 5600G") }, builtInParts))!;
    expect(igpu.attributes.gpuModel).toBe("Radeon Vega 7 (dahili)");
    expect(igpu.title).toBe("Ryzen 5 5600G Sistem");
    expect(planFromBuild(resolveSelection({ gpu: partId("GeForce RTX 3060 12GB") }, builtInParts))).toBeNull();
  });
});

describe("planChanges and applyPlan", () => {
  const plan = planFromPart(part("GeForce RTX 3060 12GB"));

  it("fills empty fields and marks filled ones as overwrites, off by default", () => {
    const target: FillTarget = { ...empty, title: "MSI RTX 3060 Ventus", category: "ekran-karti", specs: [{ label: "Kart gücü", value: "175 W" }] };
    const changes = planChanges(target, plan);
    const title = changes.find((change) => change.id === "title")!;
    expect(title).toMatchObject({ current: "MSI RTX 3060 Ventus", overwrite: true, on: false });
    expect(changes.find((change) => change.id === "category")).toBeUndefined();
    expect(changes.find((change) => change.id === "attr:vramGb")).toMatchObject({ current: "", next: "12 GB", overwrite: false, on: true });
    expect(changes.find((change) => change.id === "spec:Kart gücü")).toMatchObject({ overwrite: true, on: false });
    expect(changes.find((change) => change.id === "brand")).toMatchObject({ on: false });
  });

  it("applies only the chosen changes, replacing the blank spec row and keeping other rows", () => {
    const target: FillTarget = { ...empty, specs: [{ label: "Garanti", value: "Yok" }] };
    const ids = new Set(planChanges(target, plan).filter((change) => change.on).map((change) => change.id));
    const next = applyPlan(target, plan, ids);
    expect(next.category).toBe("ekran-karti");
    expect(next.title).toBe("GeForce RTX 3060 12GB");
    expect(next.brand).toBe("");
    expect(next.attributes.vramGb).toBe("12");
    expect(next.specs[0]).toEqual({ label: "Garanti", value: "Yok" });
    expect(next.specs.some((spec) => spec.label === "Kart gücü")).toBe(true);
    expect(applyPlan(empty, plan, new Set()).specs).toEqual(empty.specs);
  });

  it("appends the estimate paragraph to an existing description", () => {
    const build = planFromBuild(resolveSelection({ cpu: partId("AMD Ryzen 5 5600"), gpu: partId("GeForce RTX 3060 12GB"), ram: partId("Kingston Fury Beast 16GB (2x8GB) DDR4-3200") }, builtInParts))!;
    const target = { ...empty, description: "Temiz kullanıldı." };
    const change = planChanges(target, build).find((item) => item.id === "description")!;
    expect(change).toMatchObject({ overwrite: false, on: true });
    expect(applyPlan(target, build, new Set(["description"])).description).toMatch(/^Temiz kullanıldı\.\n\nTahmini/);
  });
});

describe("detectParts", () => {
  it("finds the longest catalog model named in a title", () => {
    expect(detectParts("MSI RTX 3060 Ti Gaming X", builtInParts).map((item) => item.name)).toEqual(["GeForce RTX 3060 Ti"]);
    expect(detectParts("i5 12400F kutulu", builtInParts).map((item) => item.name)).toEqual(["Intel Core i5-12400F"]);
  });

  it("returns one part per slot for a system title, and nothing for vague text", () => {
    expect(detectParts("Ryzen 5 5600 + RX 6600 oyun bilgisayarı", builtInParts).map((item) => item.slot)).toEqual(["cpu", "gpu"]);
    expect(detectParts("Oyun bilgisayarı", builtInParts)).toEqual([]);
  });
});

describe("wizardSelection", () => {
  it("reads a pasted wizard link or bare query", () => {
    const id = partId("AMD Ryzen 5 5600");
    expect(wizardSelection(`https://kurozen.tr/pc-toplama/?cpu=${id}&gpu=yok`, builtInParts)).toEqual({ cpu: id });
    expect(wizardSelection(`cpu=${id}`, builtInParts)).toEqual({ cpu: id });
    expect(wizardSelection("rastgele yazı", builtInParts)).toEqual({});
  });
});
