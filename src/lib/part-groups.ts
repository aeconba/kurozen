import type { PcPart, Socket, StorageKind } from "./pc-catalog";

/**
 * Sorts the wizard's parts into the families people shop by: a processor or graphics card by its series, a
 * motherboard by socket and chipset, memory by type and size, and so on. Built-in and store-added parts alike.
 */
export type PartGroup = { key: string; label: string; parts: PcPart[] };
type Group = { label: string; sort: number };

const SOCKET_ORDER: Socket[] = ["LGA1200", "LGA1700", "LGA1851", "AM4", "AM5"];
const STORAGE_ORDER: StorageKind[] = ["HDD", "SATA SSD", "NVMe Gen3", "NVMe Gen4", "NVMe Gen5"];
const CASE_ORDER = ["Mini-ITX", "Mini Tower (mATX)", "Full Tower", "Mid Tower"];

const cpuGroup = (name: string): Group => {
  const ryzen = /Ryzen \d (\d)\d{3}/.exec(name);
  if (ryzen) return { label: `Ryzen ${ryzen[1]}000 Serisi`, sort: 2000 + Number(ryzen[1]) };
  if (/Core Ultra \d \d{3}/.test(name)) return { label: "Intel Core Ultra 200S", sort: 1100 };
  const core = /Core i\d-(\d{2})\d{2,3}/.exec(name);
  if (core) return { label: `Intel Core ${core[1]}. Nesil`, sort: 1000 + Number(core[1]) };
  return { label: "Diğer İşlemciler", sort: 0 };
};

const gpuGroup = (name: string): Group => {
  const rtx = /RTX (\d)0\d0/.exec(name);
  if (rtx) return { label: `GeForce RTX ${rtx[1]}0 Serisi`, sort: 3000 + Number(rtx[1]) * 10 };
  if (/GTX 16\d0/.test(name)) return { label: "GeForce GTX 16 Serisi", sort: 3016 };
  if (/GTX? 10\d0/.test(name)) return { label: "GeForce GTX 10 Serisi", sort: 3010 };
  if (/GTX 9\d0/.test(name)) return { label: "GeForce GTX 900 Serisi", sort: 3009 };
  const rx = /RX (\d)\d{3}/.exec(name);
  if (rx) return { label: `Radeon RX ${rx[1]}000 Serisi`, sort: 2000 + Number(rx[1]) * 10 };
  if (/RX Vega|Radeon VII/.test(name)) return { label: "Radeon Vega ve VII", sort: 2045 };
  if (/RX [45]\d0\b/.test(name)) return { label: "Radeon RX 500 Serisi", sort: 2040 };
  const arc = /Arc ([AB])\d{3}/.exec(name);
  if (arc) return { label: `Intel Arc ${arc[1]} Serisi`, sort: arc[1] === "B" ? 1002 : 1001 };
  return { label: "Diğer Ekran Kartları", sort: 0 };
};

const psuBand = (watt: number): Group => {
  if (watt <= 550) return { label: "550 W ve altı", sort: 5 };
  if (watt <= 650) return { label: "600–650 W", sort: 4 };
  if (watt <= 750) return { label: "700–750 W", sort: 3 };
  if (watt <= 850) return { label: "850 W", sort: 2 };
  return { label: "1000 W ve üstü", sort: 1 };
};

const group = (part: PcPart): Group => {
  switch (part.slot) {
    case "cpu":
      return cpuGroup(part.name);
    case "gpu":
      return gpuGroup(part.name);
    case "board":
      // Chipsets read newest-first alphabetically backwards (X870 > B850 > B650 > A620), so the label breaks ties.
      return { label: `${part.socket} · ${part.chipset}`, sort: SOCKET_ORDER.indexOf(part.socket) };
    case "ram":
      return { label: `${part.memory} · ${part.capacity} GB`, sort: (part.memory === "DDR5" ? 2000 : 1000) - part.capacity };
    case "storage":
      return { label: part.kind, sort: STORAGE_ORDER.indexOf(part.kind) };
    case "psu":
      return psuBand(part.watt);
    case "case":
      return { label: part.form, sort: CASE_ORDER.indexOf(part.form) };
    case "cooler": {
      if (part.kind === "Hava") return { label: "Hava", sort: 1000 };
      const size = /\b(120|140|240|280|360|420)\b/.exec(part.name)?.[1];
      return { label: size ? `Sıvı (AIO) · ${size} mm` : "Sıvı (AIO)", sort: 500 - Number(size ?? 0) };
    }
  }
};

export const partGroup = (part: PcPart): Group => group(part);

const byPerformance = (a: PcPart, b: PcPart) => {
  if ((a.slot === "cpu" || a.slot === "gpu") && a.slot === b.slot) return b.perf - a.perf || a.name.localeCompare(b.name, "tr");
  return a.name.localeCompare(b.name, "tr", { numeric: true });
};

/** Parts in their families: the families in shopping order (newest series first), each family's parts sorted. */
export const groupParts = (parts: PcPart[]): PartGroup[] => {
  const map = new Map<string, Group & { parts: PcPart[] }>();
  for (const part of parts) {
    const found = group(part);
    const entry = map.get(found.label) ?? { ...found, parts: [] };
    entry.parts.push(part);
    map.set(found.label, entry);
  }
  return [...map.values()]
    .sort((a, b) => b.sort - a.sort || b.label.localeCompare(a.label, "tr", { numeric: true }))
    .map(({ label, parts: members }) => ({ key: label, label, parts: members.sort(byPerformance) }));
};
