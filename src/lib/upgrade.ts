/**
 * Sistemini Yükselt: from the parts someone has now, which single change helps most at their resolution and games.
 * Every figure comes from the wizard's own estimate (estimateFps), so it is as rough as that and is shown as "tahmini".
 * Suggestions are real catalog models; the processor ones keep the socket, the platform one changes board and memory.
 */
import { detectParts } from "./catalog-fill";
import { SLOTS, type Slot, type BoardPart, type CpuPart, type GpuPart, type PcPart, type RamPart, type StoragePart } from "./pc-catalog";
import {
  checkBuild,
  estimateFps,
  fitsBuild,
  games as allGames,
  powerEstimate,
  resolutions,
  selectionFromParams,
  selectionToQuery,
  systemScore,
  type Game,
  type Preset,
  type Resolution,
  type Resolved,
  type Selection,
} from "./pc-wizard";

export type UpgradeTarget = { resolution: Resolution; preset: Preset; games: string[] };
export const DEFAULT_GAMES = ["cs2", "valorant", "fortnite", "cyberpunk"];
const PRESETS: Preset[] = ["orta", "yuksek", "ultra"];

export type GameFps = { game: Game; fps: number | null; limit: "gpu" | "cpu" | "cap" | null };
export type GameDelta = { game: Game; before: number | null; after: number | null };

export type UpgradeKind = "gpu" | "cpu" | "platform" | "ram" | "storage";
export type Upgrade = {
  key: string;
  kind: UpgradeKind;
  /** The new parts, in slot order. */
  parts: PcPart[];
  /** Names of the parts they replace (empty when the slot was empty). */
  replaces: string[];
  /** Estimated average FPS gain in percent, or null when the change is not about FPS (an SSD). */
  gain: number | null;
  deltas: GameDelta[];
  notes: string[];
  /** The power supply the new system needs, when the current one is too small. */
  psuNeeded?: number;
  /** Which step of the ladder this is, for graphics cards and processors. */
  tier?: UpgradeTier;
  /** The whole system after the change, for the wizard link and the request. */
  selection: Selection;
};

export type UpgradeResult = { current: GameFps[]; bottleneck: "gpu" | "cpu" | "denge"; upgrades: Upgrade[] };

type Input = { build: Resolved; resolution: Resolution; preset: Preset; games: Game[]; catalog: PcPart[] };

const fpsOf = (build: Resolved, input: Input): GameFps[] =>
  input.games.map((game) => {
    const estimate = estimateFps(game, build, input.resolution, input.preset);
    return { game, fps: estimate?.fps ?? null, limit: estimate?.limit ?? null };
  });

/** Average of the per-game gains, in whole percent. */
const gainOf = (before: GameFps[], after: GameFps[]): number | null => {
  const pairs = before.flatMap((row, index) => {
    const next = after[index]?.fps;
    return row.fps && next ? [next / row.fps - 1] : [];
  });
  if (pairs.length === 0) return null;
  return Math.round((pairs.reduce((sum, value) => sum + value, 0) / pairs.length) * 100);
};

const selectionOf = (build: Resolved): Selection => Object.fromEntries(SLOTS.flatMap((slot) => (build[slot] ? [[slot, build[slot]!.id]] : [])));

/** Notes every change carries: the power supply, and what the compatibility check says about the new system. */
const notesFor = (before: Resolved, after: Resolved): { notes: string[]; psuNeeded?: number } => {
  const notes: string[] = [];
  let psuNeeded: number | undefined;
  const power = powerEstimate(after);
  if (power && before.psu && before.psu.watt < power.recommended) {
    psuNeeded = power.recommended;
    notes.push(`Güç kaynağı da değişmeli: ${before.psu.watt} W yetmez, en az ${power.recommended} W önerilir.`);
  } else if (power && !before.psu && after.gpu !== before.gpu) {
    notes.push(`Güç kaynağını seçmedin; bu sistem için en az ${power.recommended} W önerilir.`);
  }
  // Only a new processor brings a BIOS question; one the current system already has is not this change's to mention.
  if (after.cpu !== before.cpu) {
    for (const check of checkBuild(after)) if (check.key === "bios" && check.status !== "ok") notes.push(check.detail);
  }
  return { notes, psuNeeded };
};

const make = (input: Input, before: GameFps[], kind: UpgradeKind, parts: PcPart[], fpsMatters = true): Upgrade => {
  const after: Resolved = { ...input.build };
  for (const part of parts) (after as Record<string, PcPart>)[part.slot] = part;
  const afterFps = fpsOf(after, input);
  const { notes, psuNeeded } = notesFor(input.build, after);
  return {
    key: `${kind}:${parts.map((part) => part.id).join("+")}`,
    kind,
    parts,
    replaces: parts.flatMap((part) => (input.build[part.slot] ? [input.build[part.slot]!.name] : [])),
    gain: fpsMatters ? gainOf(before, afterFps) : null,
    deltas: before.map((row, index) => ({ game: row.game, before: row.fps, after: afterFps[index]?.fps ?? null })),
    notes,
    psuNeeded,
    selection: selectionOf(after),
  };
};

export type UpgradeTier = "ekonomik" | "dengeli" | "tavan";
/** The step's name on the card: the top step is where the other part starts to hold this one back. */
export const tierLabel = (kind: UpgradeKind, tier: UpgradeTier) =>
  tier === "tavan" ? (kind === "gpu" ? "İşlemcinin sınırı" : "Kartın sınırı") : tier === "ekonomik" ? "Ekonomik" : "Dengeli";

/**
 * Three steps measured against the most this system can gain from the slot (the rest of the parts set the ceiling): for
 * each, the least powerful part that reaches it, so the sensible buy and not the most expensive one.
 */
const watts = (item: Upgrade) => {
  const part = item.parts[0];
  return part && (part.slot === "gpu" || part.slot === "cpu") ? part.power : 0;
};

const steps = <T extends PcPart>(options: Upgrade[], floor: number, perf: (part: T) => number): Upgrade[] => {
  const ceiling = Math.max(0, ...options.map((item) => item.gain ?? 0));
  if (ceiling < floor) return [];
  const targets: [UpgradeTier, number][] = [
    ["ekonomik", Math.max(floor, ceiling * 0.35)],
    ["dengeli", Math.max(floor, ceiling * 0.7)],
    ["tavan", ceiling * 0.95],
  ];
  const chosen: Upgrade[] = [];
  for (const [tier, threshold] of targets) {
    const reaching = options.filter((item) => (item.gain ?? 0) >= threshold).sort((a, b) => perf(a.parts[0] as T) - perf(b.parts[0] as T));
    const least = reaching[0] ? perf(reaching[0].parts[0] as T) : 0;
    // Within a few percent of the weakest that does it, the frugal one wins: usually the newer generation, and no new power supply.
    const best = reaching.filter((item) => perf(item.parts[0] as T) <= least * 1.08).sort((a, b) => watts(a) - watts(b))[0];
    if (!best) continue;
    const same = chosen.findIndex((item) => item.key === best.key);
    // One part can answer two steps; it keeps the higher one's name.
    if (same >= 0) chosen.splice(same, 1);
    chosen.push({ ...best, tier });
  }
  return chosen;
};

/**
 * Generations whose makers stopped regular game driver updates (NVIDIA Maxwell and Pascal, AMD Polaris and Vega): fine to
 * keep, not something to buy as an upgrade.
 */
const OUTDATED_GPU = /GTX (7|9|10)\d\d|Vega|Radeon VII|R9 |RX [45]\d\d\b/;

const gpuUpgrades = (input: Input, before: GameFps[]): Upgrade[] => {
  const current = input.build.gpu?.perf ?? 0;
  const vram = Math.max(8, input.build.gpu?.vram ?? 0);
  const options = input.catalog
    .filter((part): part is GpuPart => part.slot === "gpu" && part.perf > current * 1.15 && part.vram >= vram && !OUTDATED_GPU.test(part.name) && !part.custom)
    .map((gpu) => make(input, before, "gpu", [gpu]))
    // The wizard's own balance rule: a card the processor would hold back is money spent on FPS you will not see.
    .filter((item) => !systemScore(selectionBuild(item, input))?.balance?.startsWith("İşlemci"));
  return steps<GpuPart>(options, 15, (part) => part.perf);
};

const cpuUpgrades = (input: Input, before: GameFps[]): Upgrade[] => {
  const { cpu, board, ram, gpu } = input.build;
  if (!cpu) return [];
  const options = input.catalog
    .filter(
      (part): part is CpuPart =>
        part.slot === "cpu" &&
        !part.custom &&
        part.socket === cpu.socket &&
        part.perf > cpu.perf * 1.08 &&
        (!ram || part.memory.includes(ram.memory)) &&
        (!board || part.memory.includes(board.memory)) &&
        // Without a card the new processor must still have graphics.
        (gpu !== undefined || part.igpu !== null),
    )
    .map((part) => make(input, before, "cpu", [part]))
    .filter((item) => !checkBuild(selectionBuild(item, input)).some((check) => check.status === "problem" && check.key === "bios"));
  return steps<CpuPart>(options, 8, (part) => part.perf);
};

const selectionBuild = (item: Upgrade, input: Input): Resolved => {
  const build: Resolved = { ...input.build };
  for (const part of item.parts) (build as Record<string, PcPart>)[part.slot] = part;
  return build;
};

/** A newer platform (AM5, DDR5) when the processor holds the card back and the socket has nothing much better. */
const platformUpgrade = (input: Input, before: GameFps[], bestCpuGain: number): Upgrade | null => {
  const { ram, case: box } = input.build;
  const boards = input.catalog.filter((part): part is BoardPart => part.slot === "board" && part.socket === "AM5" && !part.custom && (!box || fitsBuild(part, { case: box })));
  const board = boards.find((part) => part.chipset === "B650") ?? boards[0];
  const capacity = Math.max(32, ram?.capacity ?? 0);
  const memory = input.catalog
    .filter((part): part is RamPart => part.slot === "ram" && part.memory === "DDR5" && part.capacity === capacity && part.sticks === 2 && !part.custom)
    .sort((a, b) => Math.abs(a.speed - 6000) - Math.abs(b.speed - 6000))[0];
  if (!board || !memory) return null;
  const options = input.catalog
    .filter((part): part is CpuPart => part.slot === "cpu" && part.socket === "AM5" && !part.custom && (input.build.gpu !== undefined || part.igpu !== null))
    .map((cpu) => make(input, before, "platform", [cpu, board, memory]));
  const enough = Math.max(25, bestCpuGain + 10);
  const pick =
    options.filter((item) => (item.gain ?? 0) >= enough).sort((a, b) => (a.parts[0] as CpuPart).perf - (b.parts[0] as CpuPart).perf)[0] ??
    options.sort((a, b) => (b.gain ?? 0) - (a.gain ?? 0))[0];
  if (!pick || (pick.gain ?? 0) < bestCpuGain + 10) return null;
  return { ...pick, notes: [...pick.notes, "İşlemci, anakart ve bellek birlikte değişir; eskileri takasla değerlendirebiliriz."] };
};

const ramUpgrade = (input: Input, before: GameFps[]): Upgrade | null => {
  const { ram, board, cpu } = input.build;
  const type = ram?.memory ?? board?.memory ?? cpu?.memory[0];
  const need = Math.max(16, ...input.games.map((game) => game.ram));
  // Without the current memory we cannot say it is too little.
  if (!ram || !type || ram.capacity >= need) return null;
  const target = need >= 32 || (ram && ram.capacity >= 16) ? 32 : 16;
  const kit = input.catalog
    .filter((part): part is RamPart => part.slot === "ram" && part.memory === type && part.capacity === target && part.sticks === 2 && !part.custom)
    .sort((a, b) => Math.abs(a.speed - (ram?.speed ?? 3200)) - Math.abs(b.speed - (ram?.speed ?? 3200)))[0];
  if (!kit) return null;
  const item = make(input, before, "ram", [kit]);
  const heavy = input.games.filter((game) => ram && ram.capacity < game.ram).map((game) => game.name);
  return {
    ...item,
    notes: [...item.notes, ...(heavy.length ? [`${heavy.join(", ")} en az ${need} GB bellekle takılmadan çalışır.`] : [])],
  };
};

const storageUpgrade = (input: Input, before: GameFps[]): Upgrade | null => {
  const { storage } = input.build;
  // Only an HDD we know of; with no drive chosen there is nothing to compare.
  if (!storage || storage.kind !== "HDD") return null;
  const capacity = Math.max(1000, storage?.capacity && storage.capacity <= 2000 ? storage.capacity : 1000);
  const drive = input.catalog.find((part): part is StoragePart => part.slot === "storage" && part.kind === "NVMe Gen4" && part.capacity === capacity && !part.custom);
  if (!drive) return null;
  const item = make(input, before, "storage", [drive], false);
  return { ...item, notes: [...item.notes, "FPS'i değiştirmez; Windows'un, oyunların ve haritaların açılışı belirgin hızlanır."] };
};

export const analyzeUpgrade = (input: Input): UpgradeResult | null => {
  const current = fpsOf(input.build, input);
  if (current.every((row) => row.fps === null)) return null;
  const limits = current.map((row) => row.limit);
  const gpuBound = limits.filter((limit) => limit === "gpu").length;
  const cpuBound = limits.filter((limit) => limit === "cpu").length;
  const bottleneck = gpuBound > cpuBound ? "gpu" : cpuBound > gpuBound ? "cpu" : "denge";

  const gpu = gpuUpgrades(input, current);
  const cpu = cpuUpgrades(input, current);
  const bestCpu = Math.max(0, ...cpu.map((item) => item.gain ?? 0));
  const platform = input.build.cpu?.socket !== "AM5" && bottleneck === "cpu" ? platformUpgrade(input, current, bestCpu) : null;
  const byGain = [...gpu, ...cpu, ...(platform ? [platform] : []), ...[ramUpgrade(input, current)].filter((item): item is Upgrade => item !== null)]
    .filter((item) => (item.gain ?? 0) > 0 || item.kind === "ram")
    .sort((a, b) => (b.gain ?? 0) - (a.gain ?? 0));
  const storage = storageUpgrade(input, current);
  return { current, bottleneck, upgrades: [...byGain, ...(storage ? [storage] : [])] };
};

type StockListing = { id: string; title: string; status: string; category: string; attributes?: Record<string, string | number | boolean> };

/** The listing category a part is sold under; a system or a laptop that happens to hold the part is not an upgrade. */
const slotCategory: Record<Slot, string> = {
  cpu: "islemci",
  board: "anakart",
  ram: "ram",
  gpu: "ekran-karti",
  storage: "depolama",
  psu: "guc-kaynagi",
  case: "kasa",
  cooler: "sogutma",
};

/** Published part listings that carry this part, by the title or the model detail. */
export const stockFor = <T extends StockListing>(part: PcPart, listings: T[], catalog: PcPart[]): T[] =>
  listings.filter((listing) => {
    if (listing.status !== "yayinda" || listing.category !== slotCategory[part.slot]) return false;
    const details = [listing.attributes?.gpuModel, listing.attributes?.cpuModel].filter((value) => typeof value === "string");
    return [listing.title, ...details].some((text) => detectParts(text, catalog).some((found) => found.id === part.id));
  });

/** The page address: the parts, then cozunurluk, ayar and oyun (comma list). */
export const upgradeQuery = (selection: Selection, target: UpgradeTarget): string => {
  const params = new URLSearchParams(selectionToQuery(selection));
  params.set("cozunurluk", target.resolution);
  params.set("ayar", target.preset);
  params.set("oyun", target.games.join(","));
  return params.toString();
};

export const upgradeFromParams = (params: URLSearchParams, catalog: PcPart[]): { selection: Selection; target: UpgradeTarget } => {
  const resolution = resolutions.find((item) => item === params.get("cozunurluk")) ?? "1080p";
  const preset = PRESETS.find((item) => item === params.get("ayar")) ?? "yuksek";
  const chosen = (params.get("oyun") ?? "").split(",").filter((key) => allGames.some((game) => game.key === key));
  return { selection: selectionFromParams(params, catalog), target: { resolution, preset, games: chosen.length ? [...new Set(chosen)].slice(0, 6) : DEFAULT_GAMES } };
};
