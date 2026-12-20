import { formatAttribute, templates, type Attributes } from "./attributes";
import type { Listing } from "./types";

/**
 * The listing's details as one clean list, for the listing page and the Instagram images. Template fields come first in
 * their own order; the seller's free rows follow. Nothing is said twice:
 * - a free row with the same name as a field is dropped (the field wins);
 * - a free row that names the same part in other words ("Bellek" for RAM, "SSD" / "HDD" for storage) takes the field's
 *   place, since the seller wrote it in more detail;
 * - the case row absorbs the case form; the maker row goes when the model is known;
 * - a free row whose value only repeats a field's ("650W" after "650 W") is dropped.
 */
export type Spec = { label: string; value: string };
export type SpecSource = Pick<Listing, "category" | "specs"> & { attributes?: Attributes };

const key = (text: string) => text.toLocaleLowerCase("tr").replace(/[^\p{L}\p{N}]+/gu, "");

/** Free-row names that stand for a template field. Exact names only: "Güç bağlantısı" is not the power supply. */
const ALIASES: Record<string, string[]> = {
  cpuModel: ["işlemci", "cpu"],
  gpuModel: ["ekran kartı", "gpu", "grafik kartı"],
  ramGb: ["ram", "bellek", "ram bellek", "hafıza", "sistem belleği", "memory"],
  storageGb: ["depolama", "depolama alanı", "ssd", "hdd", "nvme", "m.2", "disk", "sabit disk", "harddisk"],
  psuWatt: ["güç", "güç kaynağı", "psu", "power supply"],
};
const aliasKeys = Object.fromEntries(Object.entries(ALIASES).map(([field, names]) => [field, new Set(names.map(key))]));
const MAKER_OF: Record<string, string> = { cpuBrand: "cpuModel", gpuBrand: "gpuModel" };

export const displaySpecs = (listing: SpecSource, options: { skipNo?: boolean } = {}): Spec[] => {
  const fields = templates[listing.category] ?? [];
  const attributes = listing.attributes ?? {};
  const fieldLabels = new Set(fields.filter((field) => attributes[field.key] !== undefined).map((field) => key(field.label)));
  // Free rows still to place; a field's same-name row is dropped up front.
  const free = listing.specs
    .map((spec) => ({ label: spec.label.trim(), value: spec.value.trim() }))
    .filter((spec) => spec.label && spec.value && !fieldLabels.has(key(spec.label)));
  const take = (match: (spec: Spec) => boolean) => {
    const found = free.filter(match);
    for (const spec of found) free.splice(free.indexOf(spec), 1);
    return found;
  };

  const rows: Spec[] = [];
  for (const field of fields) {
    const value = attributes[field.key];
    if (value === undefined) continue;
    if (options.skipNo && value === false) continue;
    const maker = MAKER_OF[field.key];
    if (maker && attributes[maker] !== undefined) continue;
    const text = formatAttribute(field, value);
    const aliases = aliasKeys[field.key];
    if (aliases) {
      const own = take((spec) => aliases.has(key(spec.label)));
      if (own.length > 0) {
        rows.push(...own);
        continue;
      }
    }
    if (field.key === "caseForm") {
      const [caseRow] = take((spec) => key(spec.label) === "kasa");
      if (caseRow) {
        rows.push({ label: caseRow.label, value: key(caseRow.value).includes(key(text)) ? caseRow.value : `${caseRow.value} · ${text}` });
        continue;
      }
    }
    rows.push({ label: field.label, value: text });
  }
  // A free row that only repeats a field's value ("PSU gücü: 650W" after "Güç: 650 W") is dropped; rows of the
  // same kind that share a value ("Arka kamera" / "Ön kamera: 12 MP") and yes/no answers all stay.
  const fieldValues = new Set(
    rows.filter((row) => /\d/.test(row.value) && fields.some((field) => field.label === row.label)).map((row) => key(row.value)),
  );
  rows.push(...free.filter((spec) => !fieldValues.has(key(spec.value))));
  return rows;
};
