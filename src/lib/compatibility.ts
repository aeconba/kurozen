import { modelKey } from "./pricing";
import type { ListingCategory } from "./types";

/**
 * Do the parts of a proposal fit together? Read only from the listings' own details (category templates); a value
 * that is missing or "Diğer" is never guessed, the check says it could not be made.
 */
export type CompatPart = { id: string; title: string; category: ListingCategory; attributes?: Record<string, string | number | boolean> };
export type CompatStatus = "ok" | "problem" | "unknown";
export type CompatCheck = { key: string; label: string; status: CompatStatus; detail: string };

/**
 * The card makers' published "recommended system power" (NVIDIA, AMD product pages), by model key. Cards not here
 * get no number rather than an estimate. The RTX 3050 is left out on purpose: its 8 GB and 6 GB versions share the
 * name but not the figure (550 W against 300 W).
 */
const RECOMMENDED_PSU: Record<string, number> = {
  "gtx 1060": 400, "gtx 1070": 500, "gtx 1070 ti": 500, "gtx 1080": 500, "gtx 1080 ti": 600,
  "gtx 1650": 300, "gtx 1650 super": 350, "gtx 1660": 450, "gtx 1660 super": 450, "gtx 1660 ti": 450,
  "rtx 2060": 500, "rtx 2060 super": 550, "rtx 2070": 550, "rtx 2070 super": 650, "rtx 2080": 650, "rtx 2080 super": 650, "rtx 2080 ti": 650,
  "rtx 3060": 550, "rtx 3060 ti": 600, "rtx 3070": 650, "rtx 3070 ti": 750, "rtx 3080": 750, "rtx 3080 ti": 750, "rtx 3090": 750, "rtx 3090 ti": 850,
  "rtx 4060": 550, "rtx 4060 ti": 550, "rtx 4070": 650, "rtx 4070 super": 650, "rtx 4070 ti": 700, "rtx 4070 ti super": 700, "rtx 4080": 750, "rtx 4080 super": 750, "rtx 4090": 850,
  "rtx 5070": 650, "rtx 5070 ti": 750, "rtx 5080": 850, "rtx 5090": 1000,
  "rx 570": 450, "rx 580": 500, "rx 5600 xt": 550, "rx 5700": 600, "rx 5700 xt": 600,
  "rx 6600": 450, "rx 6600 xt": 500, "rx 6650 xt": 500, "rx 6700 xt": 650, "rx 6750 xt": 650, "rx 6800": 650, "rx 6800 xt": 750, "rx 6900 xt": 850, "rx 6950 xt": 850,
  "rx 7600": 550, "rx 7600 xt": 600, "rx 7700 xt": 700, "rx 7800 xt": 700, "rx 7900 gre": 700, "rx 7900 xt": 750, "rx 7900 xtx": 800,
};

export const recommendedPsu = (gpu: string): number | null => {
  const key = modelKey(gpu);
  return key === null ? null : (RECOMMENDED_PSU[key] ?? null);
};

const text = (part: CompatPart, key: string) => {
  const value = part.attributes?.[key];
  return typeof value === "string" && value !== "" && value !== "Diğer" ? value : null;
};

const CASE_FITS: Record<string, { fits: string[]; unsure: string[] }> = {
  "Full Tower": { fits: ["E-ATX", "ATX", "Micro-ATX", "Mini-ITX"], unsure: [] },
  "Mid Tower": { fits: ["ATX", "Micro-ATX", "Mini-ITX"], unsure: ["E-ATX"] },
  "Mini Tower (mATX)": { fits: ["Micro-ATX", "Mini-ITX"], unsure: [] },
  "Mini-ITX": { fits: ["Mini-ITX"], unsure: [] },
};

const COOLER_FLAG: Record<string, "amdSupport" | "intelSupport"> = { AM4: "amdSupport", AM5: "amdSupport", LGA1700: "intelSupport", LGA1851: "intelSupport" };

const pairs = (parts: CompatPart[], a: ListingCategory, b: ListingCategory) =>
  parts.filter((part) => part.category === a).flatMap((left) => parts.filter((part) => part.category === b).map((right) => [left, right] as const));

const missing = "İlanda bu bilgi yok.";

export const compatibility = (parts: CompatPart[]): CompatCheck[] => {
  const checks: CompatCheck[] = [];
  const add = (key: string, label: string, status: CompatStatus, detail: string) => checks.push({ key, label, status, detail });

  for (const [cpu, board] of pairs(parts, "islemci", "anakart")) {
    const label = `Soket: ${cpu.title} ↔ ${board.title}`;
    const [a, b] = [text(cpu, "socket"), text(board, "socket")];
    if (!a || !b) add(`socket:${cpu.id}:${board.id}`, label, "unknown", missing);
    else add(`socket:${cpu.id}:${board.id}`, label, a === b ? "ok" : "problem", a === b ? `İkisi de ${a}.` : `İşlemci ${a}, anakart ${b}.`);
  }

  for (const [ram, board] of pairs(parts, "ram", "anakart")) {
    const label = `Bellek: ${ram.title} ↔ ${board.title}`;
    const [a, b] = [text(ram, "memoryType"), text(board, "memoryType")];
    if (!a || !b) add(`memory:${ram.id}:${board.id}`, label, "unknown", missing);
    else add(`memory:${ram.id}:${board.id}`, label, a === b ? "ok" : "problem", a === b ? `İkisi de ${a}.` : `RAM ${a}, anakart ${b} istiyor.`);
  }

  for (const [gpu, psu] of pairs(parts, "ekran-karti", "guc-kaynagi")) {
    const label = `Güç: ${gpu.title} ↔ ${psu.title}`;
    // The model field first: a title may also name a card it only compares with ("RX 6600 – RTX 3060 dengi").
    const model = text(gpu, "gpuModel");
    const need = recommendedPsu(model && modelKey(model) ? model : gpu.title);
    const watt = psu.attributes?.psuWatt;
    if (need === null) add(`power:${gpu.id}:${psu.id}`, label, "unknown", "Bu kart için üreticinin önerdiği güç bilgisi bizde yok.");
    else if (typeof watt !== "number") add(`power:${gpu.id}:${psu.id}`, label, "unknown", missing);
    else
      add(`power:${gpu.id}:${psu.id}`, label, watt >= need ? "ok" : "problem", `Kartın üreticisi en az ${need} W öneriyor; güç kaynağı ${watt} W.`);
  }

  for (const [board, box] of pairs(parts, "anakart", "kasa")) {
    const label = `Boyut: ${board.title} ↔ ${box.title}`;
    const [form, size] = [text(board, "formFactor"), text(box, "caseForm")];
    const rule = size ? CASE_FITS[size] : undefined;
    if (!form || !rule) add(`form:${board.id}:${box.id}`, label, "unknown", missing);
    else if (rule.fits.includes(form)) add(`form:${board.id}:${box.id}`, label, "ok", `${form} anakart ${size} kasaya sığar.`);
    else if (rule.unsure.includes(form)) add(`form:${board.id}:${box.id}`, label, "unknown", `${form} anakart her ${size} kasaya sığmaz; kasanın ölçüsüne bakılmalı.`);
    else add(`form:${board.id}:${box.id}`, label, "problem", `${form} anakart ${size} kasaya sığmaz.`);
  }

  for (const [cpu, cooler] of pairs(parts, "islemci", "sogutma")) {
    const label = `Soğutucu: ${cooler.title} ↔ ${cpu.title}`;
    const socket = text(cpu, "socket");
    const flag = socket ? COOLER_FLAG[socket] : undefined;
    const value = flag ? cooler.attributes?.[flag] : undefined;
    if (!socket || !flag || typeof value !== "boolean") add(`cooler:${cooler.id}:${cpu.id}`, label, "unknown", missing);
    else add(`cooler:${cooler.id}:${cpu.id}`, label, value ? "ok" : "problem", value ? `${socket} soketini destekliyor.` : `${socket} soketini desteklemiyor.`);
  }

  return checks;
};
