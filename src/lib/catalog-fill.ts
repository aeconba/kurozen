/**
 * Katalogdan hızlı ilan: turns a part of the PC wizard's catalog, or a whole build, into listing fields
 * (category, title, template details, spec rows, summary), and lists what that would change in a listing being edited.
 *
 * Only facts the catalog holds are filled. Anything that depends on the item itself (box, health, length,
 * the card maker) is named in `manual` for the admin to enter by hand. Spec rows never repeat a template detail,
 * because the listing page shows both in one table.
 */
import { templates, type AttributeDraft } from "./attributes";
import { categoryLabel } from "./labels";
import { partGroup } from "./part-groups";
import { SLOTS, type PcPart, type Slot } from "./pc-catalog";
import { checkBuild, estimateFps, games, selectionFromParams, type Resolved, type Selection, type WizardCheck } from "./pc-wizard";
import type { ListingCategory, ListingSpec } from "./types";

export type FillPlan = {
  category: ListingCategory;
  /** The listing's Marka; empty when the catalog cannot know it. */
  brand: string;
  /** Why the brand may be wrong, e.g. a card's chip maker is not its board maker. Such a brand starts unticked. */
  brandHint?: string;
  title: string;
  summary: string;
  /** Text added to the description (a ready system's estimates). */
  description?: string;
  attributes: AttributeDraft;
  specs: ListingSpec[];
  /** Labels of the category's details the catalog cannot fill. */
  manual: string[];
  /** A ready system's compatibility checks. */
  checks?: WizardCheck[];
};

/** The parts of the listing editor's draft a fill can touch. */
export type FillTarget = {
  title: string;
  category: ListingCategory;
  brand: string;
  summary: string;
  description: string;
  attributes: AttributeDraft;
  specs: ListingSpec[];
};

export type FillChange = {
  id: string;
  label: string;
  current: string;
  next: string;
  /** The field already holds something else. */
  overwrite: boolean;
  /** Ticked when the dialog opens: empty fields yes, overwrites no. */
  on: boolean;
  hint?: string;
};

const SUMMARY_LIMIT = 160;

const slotCategory: Record<Slot, ListingCategory> = {
  cpu: "islemci",
  gpu: "ekran-karti",
  board: "anakart",
  ram: "ram",
  storage: "depolama",
  psu: "guc-kaynagi",
  case: "kasa",
  cooler: "sogutma",
};

const decimal = (value: number) => value.toLocaleString("tr-TR");
const yes = (value: boolean) => (value ? "evet" : "hayir");
const sizeText = (gb: number) => (gb >= 1000 ? `${decimal(gb / 1000)} TB` : `${gb} GB`);
const hasSize = (name: string) => /\d\s?(GB|TB)\b/i.test(name);

/** Drives are sold as 500 GB, 1 TB…; the site's storage filter steps are 512, 1024…, so those sizes are listed on them. */
export const storageGb = (capacity: number): number => {
  if (capacity >= 1000 && capacity % 1000 === 0) return (capacity / 1000) * 1024;
  if (capacity === 500 || capacity === 250 || capacity === 125) return (capacity / 125) * 128;
  return capacity;
};

const shortCpu = (name: string) => name.replace(/^(AMD|Intel)\s+/, "");
const shortGpu = (name: string) => name.replace(/^(NVIDIA\s+)?(GeForce|Radeon)\s+/, "").replace(/^Intel\s+/, "");

const cpuGeneration = (part: PcPart): string | undefined => {
  const label = partGroup(part).label;
  if (label.startsWith("Diğer")) return undefined;
  return label.replace(/ Serisi$/, "").replace(/^Intel Core (?=\d)/, "").replace(/^Intel /, "");
};

const cpuBrandOption = (brand: string) => (brand === "AMD" || brand === "Intel" ? brand : "Diğer");

/** One sentence: the name, then its key facts; cut at a word when it would pass the card's limit. */
const summaryOf = (lead: string, facts: string[], tail = "") => {
  const text = `${lead}: ${facts.join(", ")}${tail}.`;
  if (text.length <= SUMMARY_LIMIT) return text;
  const cut = text.slice(0, SUMMARY_LIMIT - 1);
  return `${cut.slice(0, cut.lastIndexOf(" "))}…`;
};

type PartFill = { title: string; brand: string; brandHint?: string; attributes: AttributeDraft; specs: ListingSpec[]; facts: string[] };

const partFill = (part: PcPart): PartFill => {
  const base = { title: part.name, brand: part.brand };
  switch (part.slot) {
    case "cpu": {
      const generation = cpuGeneration(part);
      return {
        ...base,
        attributes: {
          cpuBrand: cpuBrandOption(part.brand),
          cpuModel: part.name,
          socket: part.socket,
          cores: String(part.cores),
          threads: String(part.threads),
          ...(generation ? { cpuGeneration: generation } : {}),
          igpu: yes(part.igpu !== null),
        },
        specs: [
          { label: "En yüksek hız", value: `${decimal(part.boostGhz)} GHz` },
          ...(part.igpu ? [{ label: "Grafik birimi", value: part.igpu }] : []),
          { label: "Bellek desteği", value: part.memory.join(" / ") },
          { label: "Güç sınırı", value: `${part.power} W` },
        ],
        facts: [`${part.cores} çekirdek / ${part.threads} iş parçacığı`, `${decimal(part.boostGhz)} GHz'e kadar`, `${part.socket} soket`],
      };
    }
    case "gpu":
      return {
        ...base,
        title: hasSize(part.name) ? part.name : `${part.name} ${part.vram} GB`,
        brandHint: "Yonganın üreticisi. Kartı MSI, ASUS, Gigabyte gibi bir marka yaptıysa Marka'ya onu yaz.",
        attributes: {
          gpuBrand: ["NVIDIA", "AMD", "Intel"].includes(part.brand) ? part.brand : "",
          gpuModel: part.name,
          vramGb: String(part.vram),
        },
        specs: [{ label: "Kart gücü", value: `${part.power} W` }],
        facts: [`${part.vram} GB video belleği`, `${part.power} W kart gücü`],
      };
    case "board":
      return {
        ...base,
        attributes: {
          socket: part.socket,
          chipset: part.chipset,
          formFactor: part.form,
          memoryType: part.memory,
          // Only a name that says Wi-Fi is sure; boards without it in the name are left to the admin.
          ...(/wi-?fi|\bax\b/i.test(part.name) ? { wifi: "evet" } : {}),
        },
        specs: [],
        facts: [`${part.socket} soket`, `${part.chipset} yonga seti`, part.form, `${part.memory} bellek`],
      };
    case "ram":
      return {
        ...base,
        attributes: {
          ramGb: String(part.capacity),
          modules: String(part.sticks),
          memoryType: part.memory,
          speedMhz: String(part.speed),
          ...(/\bRGB\b/.test(part.name) ? { rgb: "evet" } : {}),
        },
        specs: [],
        facts: [`${part.capacity} GB (${part.sticks}×${part.capacity / part.sticks} GB)`, part.memory, `${part.speed} MHz`],
      };
    case "storage":
      return {
        ...base,
        attributes: {
          driveType: part.kind === "HDD" ? "HDD" : part.kind === "SATA SSD" ? "SATA SSD" : "NVMe SSD",
          storageGb: String(storageGb(part.capacity)),
        },
        specs: [{ label: "Arayüz", value: part.kind }],
        facts: [part.kind, sizeText(part.capacity)],
      };
    case "psu":
      return {
        ...base,
        title: part.name.includes(String(part.watt)) ? part.name : `${part.name} ${part.watt} W`,
        attributes: {
          psuWatt: String(part.watt),
          psuRating: part.rating === "80+ Standart" ? "80+" : part.rating,
          modular: part.modular,
        },
        specs: [],
        facts: [`${part.watt} W`, part.rating, part.modular.toLocaleLowerCase("tr")],
      };
    case "case":
      return { ...base, attributes: { caseForm: part.form }, specs: [], facts: [part.form] };
    case "cooler": {
      const radiator = part.kind === "Sıvı (AIO)" ? /\b(120|240|280|360|420)\b/.exec(part.name)?.[1] : undefined;
      return {
        ...base,
        attributes: {
          coolerType: part.kind,
          ...(radiator ? { radiatorMm: radiator } : {}),
          amdSupport: yes(part.sockets.some((socket) => socket === "AM4" || socket === "AM5")),
          intelSupport: yes(part.sockets.some((socket) => socket === "LGA1700" || socket === "LGA1851")),
        },
        specs: [{ label: "Soket uyumu", value: part.sockets.join(", ") }],
        facts: [part.kind === "Hava" ? "Hava soğutucu" : `${radiator ? `${radiator} mm ` : ""}sıvı soğutucu`, part.sockets.join(", ")],
      };
    }
  }
};

const manualFor = (category: ListingCategory, attributes: AttributeDraft) =>
  (templates[category] ?? []).filter((field) => !attributes[field.key]).map((field) => field.label);

const dropEmpty = (attributes: AttributeDraft): AttributeDraft => Object.fromEntries(Object.entries(attributes).filter(([, value]) => value !== ""));

export const planFromPart = (part: PcPart): FillPlan => {
  const fill = partFill(part);
  const category = slotCategory[part.slot];
  const attributes = dropEmpty(fill.attributes);
  return {
    category,
    brand: fill.brand,
    brandHint: fill.brandHint,
    title: fill.title,
    summary: summaryOf(part.name, fill.facts),
    attributes,
    specs: fill.specs,
    manual: manualFor(category, attributes),
  };
};

const ESTIMATE_GAMES = ["cs2", "valorant", "fortnite", "gta5", "cyberpunk"];

/** The estimate paragraph for a ready system: 1080p, high settings, a few well-known games. */
const estimateText = (build: Resolved): string | undefined => {
  const lines = games
    .filter((game) => ESTIMATE_GAMES.includes(game.key))
    .flatMap((game) => {
      const estimate = estimateFps(game, build, "1080p", "yuksek");
      return estimate ? [`• ${game.name}: ~${estimate.fps} FPS`] : [];
    });
  if (lines.length === 0) return undefined;
  return [
    "Tahmini oyun performansı (1080p, yüksek ayarlar):",
    ...lines,
    "",
    "Bu değerler parçaların genel test ortalamalarından hesaplanan tahminlerdir, ölçüm sonucu değildir; oyun sürümüne ve sürücüye göre değişir.",
  ].join("\n");
};

const SYSTEM_SPECS: [Slot, string][] = [
  ["board", "Anakart"],
  ["ram", "Bellek (RAM)"],
  ["storage", "Depolama birimi"],
  ["psu", "Güç kaynağı"],
  ["case", "Kasa"],
  ["cooler", "İşlemci soğutucu"],
];

/** A ready system from the wizard's parts; it needs at least a processor. */
export const planFromBuild = (build: Resolved): FillPlan | null => {
  const { cpu, gpu, ram, storage, psu } = build;
  if (!cpu) return null;
  const graphics = gpu ? gpu.name : cpu.igpu ? `${cpu.igpu} (dahili)` : undefined;
  const attributes = dropEmpty({
    cpuBrand: cpuBrandOption(cpu.brand),
    cpuModel: cpu.name,
    gpuModel: graphics ?? "",
    ramGb: ram ? String(ram.capacity) : "",
    storageGb: storage ? String(storageGb(storage.capacity)) : "",
    psuWatt: psu ? String(psu.watt) : "",
    caseForm: build.case?.form ?? "",
  });
  const specs = SYSTEM_SPECS.flatMap(([slot, label]) => {
    const part = build[slot];
    if (!part) return [];
    const value = part.slot === "psu" ? `${part.name} (${part.rating})` : part.name;
    return [{ label, value }];
  });
  const facts = [
    shortCpu(cpu.name),
    ...(gpu ? [shortGpu(gpu.name)] : cpu.igpu ? [`${cpu.igpu} dahili grafik`] : []),
    ...(ram ? [`${ram.capacity} GB ${ram.memory} RAM`] : []),
    ...(storage ? [`${sizeText(storage.capacity)} ${storage.kind === "HDD" ? "HDD" : storage.kind === "SATA SSD" ? "SATA SSD" : "NVMe SSD"}`] : []),
  ];
  return {
    category: "hazir-sistem",
    brand: "",
    title: `${shortCpu(cpu.name)}${gpu ? ` + ${shortGpu(gpu.name)}` : ""} Sistem`,
    summary: summaryOf("Hazır sistem", facts),
    description: estimateText(build),
    attributes,
    specs,
    manual: manualFor("hazir-sistem", attributes),
    checks: checkBuild(build),
  };
};

const same = (a: string, b: string) => a.trim().toLocaleLowerCase("tr") === b.trim().toLocaleLowerCase("tr");

/** A detail's value as the listing page shows it ("12 GB", "Evet"). */
const detailText = (category: ListingCategory, key: string, value: string) => {
  const field = templates[category]?.find((item) => item.key === key);
  if (!value || !field) return value;
  if (field.type === "boolean") return value === "evet" ? "Evet" : value === "hayir" ? "Hayır" : value;
  if (field.type === "number" && field.unit) return field.unit === "%" ? `%${value}` : `${value} ${field.unit}`;
  return value;
};

/** What the plan would change in the draft, field by field; fields it would leave as they are are left out. */
export const planChanges = (target: FillTarget, plan: FillPlan): FillChange[] => {
  const changes: FillChange[] = [];
  const text = (id: string, label: string, current: string, next: string, hint?: string) => {
    if (!next || same(current, next)) return;
    const overwrite = current.trim() !== "";
    changes.push({ id, label, current: current.trim(), next, overwrite, on: !overwrite && !hint, hint });
  };
  if (target.category !== plan.category) {
    changes.push({ id: "category", label: "Kategori", current: categoryLabel[target.category], next: categoryLabel[plan.category], overwrite: false, on: true });
  }
  text("title", "Başlık", target.title, plan.title);
  text("brand", "Marka", target.brand, plan.brand, plan.brandHint);
  text("summary", "Kısa özet", target.summary, plan.summary);
  if (plan.description && !target.description.includes(plan.description)) {
    const current = target.description.trim();
    changes.push({
      id: "description",
      label: current ? "Açıklama (sonuna eklenir)" : "Açıklama",
      current,
      next: current ? `${current}\n\n${plan.description}` : plan.description,
      overwrite: false,
      on: true,
    });
  }
  for (const field of templates[plan.category] ?? []) {
    const next = plan.attributes[field.key];
    if (next === undefined) continue;
    const current = target.attributes[field.key] ?? "";
    if (same(current, next)) continue;
    const overwrite = current.trim() !== "";
    changes.push({
      id: `attr:${field.key}`,
      label: field.label,
      current: detailText(plan.category, field.key, current.trim()),
      next: detailText(plan.category, field.key, next),
      overwrite,
      on: !overwrite,
    });
  }
  for (const spec of plan.specs) {
    const existing = target.specs.find((row) => same(row.label, spec.label));
    if (existing && same(existing.value, spec.value)) continue;
    const overwrite = Boolean(existing && existing.value.trim());
    changes.push({ id: `spec:${spec.label}`, label: spec.label, current: existing?.value.trim() ?? "", next: spec.value, overwrite, on: !overwrite });
  }
  return changes;
};

/** The draft with the chosen changes made. */
export const applyPlan = (target: FillTarget, plan: FillPlan, ids: ReadonlySet<string>): FillTarget => {
  const next: FillTarget = { ...target, attributes: { ...target.attributes } };
  if (ids.has("category")) next.category = plan.category;
  if (ids.has("title")) next.title = plan.title;
  if (ids.has("brand")) next.brand = plan.brand;
  if (ids.has("summary")) next.summary = plan.summary;
  if (ids.has("description") && plan.description) {
    next.description = target.description.trim() ? `${target.description.trim()}\n\n${plan.description}` : plan.description;
  }
  for (const [key, value] of Object.entries(plan.attributes)) {
    if (ids.has(`attr:${key}`)) next.attributes[key] = value;
  }
  const chosen = plan.specs.filter((spec) => ids.has(`spec:${spec.label}`));
  if (chosen.length > 0) {
    const specs = target.specs.filter((row) => row.label.trim() || row.value.trim());
    for (const spec of chosen) {
      const index = specs.findIndex((row) => same(row.label, spec.label));
      if (index >= 0) specs[index] = { label: specs[index]!.label, value: spec.value };
      else specs.push(spec);
    }
    next.specs = specs;
  }
  return next;
};

const normal = (text: string) =>
  ` ${text
    .toLocaleLowerCase("tr")
    .replace(/[\s\-_/+(),]+/g, " ")
    .trim()} `;

/** Ways a title may name a part: "GeForce RTX 3060 12GB" is also "RTX 3060 12GB" and "RTX 3060". */
const aliases = (part: PcPart): string[] => {
  const names = new Set<string>([part.name]);
  const add = (name: string) => names.add(name.trim());
  const brandless = part.name.startsWith(`${part.brand} `) ? part.name.slice(part.brand.length + 1) : part.name;
  add(brandless);
  for (const name of [...names]) add(name.replace(/^(NVIDIA\s+)?(GeForce|Radeon|Intel|AMD)\s+/i, ""));
  for (const name of [...names]) add(name.replace(/^Core\s+/i, ""));
  for (const name of [...names]) add(name.replace(/\s+\d+\s?GB$/i, ""));
  return [...names].map(normal).filter((alias) => /\d/.test(alias) && /[a-zçğıöşü]/.test(alias) && alias.trim().length >= 4);
};

/** Catalog parts a listing title names, the longest match per slot, in the wizard's slot order. */
export const detectParts = (title: string, parts: PcPart[]): PcPart[] => {
  const text = normal(title);
  if (text.trim().length < 3) return [];
  const best = new Map<Slot, { part: PcPart; length: number }>();
  for (const part of parts) {
    const length = Math.max(0, ...aliases(part).filter((alias) => text.includes(alias)).map((alias) => alias.length));
    if (length === 0) continue;
    const current = best.get(part.slot);
    if (!current || length > current.length) best.set(part.slot, { part, length });
  }
  return SLOTS.flatMap((slot) => {
    const found = best.get(slot);
    return found ? [found.part] : [];
  });
};

/** The parts in a pasted wizard address ("…/pc-toplama/?cpu=…") or bare query ("cpu=…&gpu=…"). */
export const wizardSelection = (text: string, parts: PcPart[]): Selection => {
  const trimmed = text.trim();
  const query = trimmed.includes("?") ? trimmed.slice(trimmed.indexOf("?") + 1).split("#")[0] : trimmed;
  if (!query || !query.includes("=")) return {};
  return selectionFromParams(new URLSearchParams(query), parts);
};
