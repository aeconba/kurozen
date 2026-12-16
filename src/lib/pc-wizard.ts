import { recommendedPsu } from "./compatibility";
import { SLOTS, type CaseForm, type BoardForm, type PartOf, type PcPart, type Slot, type StorageKind } from "./pc-catalog";

/**
 * PC Toplama Sihirbazı: compatibility, power, a system score and estimated FPS, all from the catalog's data.
 * The score and FPS are estimates (see `estimateFps`); the checks are rules the makers publish.
 */

export type Selection = Partial<Record<Slot, string>>;
export type Resolved = { [S in Slot]?: PartOf<S> };

export const resolveSelection = (selection: Selection, catalog: PcPart[]): Resolved => {
  const resolved: Partial<Record<Slot, PcPart>> = {};
  for (const slot of SLOTS) {
    const id = selection[slot];
    const part = id ? catalog.find((item) => item.id === id && item.slot === slot) : undefined;
    if (part) resolved[slot] = part;
  }
  return resolved as Resolved;
};

export const selectionFromParams = (params: URLSearchParams, catalog: PcPart[]): Selection => {
  const selection: Selection = {};
  for (const slot of SLOTS) {
    const id = params.get(slot);
    if (id && catalog.some((part) => part.id === id && part.slot === slot)) selection[slot] = id;
  }
  return selection;
};

export const selectionToQuery = (selection: Selection): string => {
  const params = new URLSearchParams();
  for (const slot of SLOTS) {
    const id = selection[slot];
    if (id) params.set(slot, id);
  }
  return params.toString();
};

export type CheckStatus = "ok" | "warn" | "problem";
export type WizardCheck = { key: string; status: CheckStatus; title: string; detail: string };

const CASE_FITS: Record<CaseForm, { fits: BoardForm[]; unsure: BoardForm[] }> = {
  "Full Tower": { fits: ["E-ATX", "ATX", "Micro-ATX", "Mini-ITX"], unsure: [] },
  "Mid Tower": { fits: ["ATX", "Micro-ATX", "Mini-ITX"], unsure: ["E-ATX"] },
  "Mini Tower (mATX)": { fits: ["Micro-ATX", "Mini-ITX"], unsure: [] },
  "Mini-ITX": { fits: ["Mini-ITX"], unsure: [] },
};

/** Parts drawn by everything but the processor and the card: board, memory, drives, fans. */
const BASE_DRAW = 60;

export const powerEstimate = (build: Resolved): { draw: number; recommended: number } | null => {
  if (!build.cpu && !build.gpu) return null;
  const draw = (build.cpu?.power ?? 0) + (build.gpu?.power ?? 0) + BASE_DRAW;
  const maker = build.gpu ? (recommendedPsu(build.gpu.name) ?? 0) : 0;
  return { draw, recommended: Math.max(maker, Math.ceil((draw * 1.4) / 50) * 50) };
};

const biosCheck = (build: Resolved): WizardCheck | null => {
  const { cpu, board } = build;
  if (!cpu || !board || cpu.socket !== board.socket) return null;
  const title = "Anakart ve işlemci nesli";
  const warn = (detail: string): WizardCheck => ({ key: "bios", status: "warn", title, detail });
  const problem = (detail: string): WizardCheck => ({ key: "bios", status: "problem", title, detail });
  const chip = board.chipset;
  if (cpu.socket === "AM4") {
    if (chip === "A520" && /Ryzen \d [12]\d{3}/.test(cpu.name)) return problem("A520 anakartlar Ryzen 1000 ve 2000 serisini desteklemez.");
    if ((chip === "B450" || chip === "X470") && /Ryzen \d 5\d{3}/.test(cpu.name))
      return warn(`${chip} anakart Ryzen 5000 serisini BIOS güncellemesiyle çalıştırır; anakartın BIOS sürümüne bakılmalı.`);
  }
  if (cpu.socket === "AM5" && ["A620", "B650", "B650E", "X670E"].includes(chip) && /Ryzen \d [89]\d{3}/.test(cpu.name))
    return warn(`${chip} anakart bu işlemciyi BIOS güncellemesiyle çalıştırır; anakartın BIOS sürümüne bakılmalı.`);
  if (cpu.socket === "LGA1700" && ["H610", "B660", "Z690"].includes(chip) && /i\d-1[34]\d{3}/.test(cpu.name))
    return warn(`${chip} anakart 13. ve 14. nesil işlemcileri BIOS güncellemesiyle çalıştırır; anakartın BIOS sürümüne bakılmalı.`);
  if (cpu.socket === "LGA1200" && /i\d-11\d{3}/.test(cpu.name)) {
    if (chip === "B460" || chip === "H410") return problem(`${chip} anakart 11. nesil Intel işlemcileri desteklemez.`);
    if (chip === "Z490" || chip === "H470") return warn(`${chip} anakartta 11. nesil işlemci için BIOS güncellemesi gerekir.`);
  }
  return null;
};

const REQUIRED: Slot[] = ["cpu", "board", "ram", "storage", "psu"];
const shortName: Record<Slot, string> = {
  cpu: "işlemci",
  board: "anakart",
  ram: "bellek",
  gpu: "ekran kartı",
  storage: "depolama",
  psu: "güç kaynağı",
  case: "kasa",
  cooler: "soğutucu",
};

export const checkBuild = (build: Resolved): WizardCheck[] => {
  const checks: WizardCheck[] = [];
  const add = (key: string, status: CheckStatus, title: string, detail: string) => checks.push({ key, status, title, detail });
  const { cpu, board, ram, gpu, psu, cooler } = build;
  const box = build.case;

  const missing = REQUIRED.filter((slot) => !build[slot]);
  if (missing.length > 0) add("missing", "problem", "Eksik parçalar", `Sistemin açılması için ${missing.map((slot) => shortName[slot]).join(", ")} de seçilmeli.`);
  else add("missing", "ok", "Temel parçalar", "Açılış için gereken parçaların hepsi seçili.");

  if (cpu && board) {
    if (cpu.socket === board.socket) add("socket", "ok", "İşlemci soketi", `İşlemci ve anakart ${cpu.socket} soketli.`);
    else add("socket", "problem", "İşlemci soketi", `İşlemci ${cpu.socket}, anakart ${board.socket} soketli; birbirine takılmaz.`);
  }
  const bios = biosCheck(build);
  if (bios) checks.push(bios);

  if (ram && board) {
    if (ram.memory === board.memory) add("memory", "ok", "Bellek türü", `Anakart ve bellek ${ram.memory}.`);
    else add("memory", "problem", "Bellek türü", `Anakart ${board.memory} istiyor, seçilen bellek ${ram.memory}; takılmaz.`);
  }

  if (cpu) {
    if (gpu) add("display", "ok", "Görüntü çıkışı", "Görüntü ekran kartından alınır.");
    else if (cpu.igpu) add("display", "ok", "Görüntü çıkışı", `Ekran kartı yok; görüntü işlemcinin ${cpu.igpu} grafiğinden alınır.`);
    else add("display", "problem", "Görüntü çıkışı", "Bu işlemcide dahili grafik yok; görüntü almak için bir ekran kartı seçilmeli.");

    if (cooler) {
      if (cooler.sockets.includes(cpu.socket)) add("cooler", "ok", "İşlemci soğutucu", `${cooler.name} ${cpu.socket} soketini destekliyor.`);
      else add("cooler", "problem", "İşlemci soğutucu", `${cooler.name} ${cpu.socket} soketini desteklemiyor.`);
    } else if (cpu.boxCooler) add("cooler", "ok", "İşlemci soğutucu", "Kutulu sürümü kendi soğutucusuyla gelir; daha sessiz ve serin bir sistem için ayrı soğutucu seçebilirsin.");
    else add("cooler", "problem", "İşlemci soğutucu", "Bu işlemci kutusundan soğutucusuz çıkar; bir soğutucu seçilmeli.");
  }

  if (board && box) {
    const rule = CASE_FITS[box.form];
    if (rule.fits.includes(board.form)) add("form", "ok", "Kasa boyutu", `${board.form} anakart ${box.form} kasaya sığar.`);
    else if (rule.unsure.includes(board.form)) add("form", "warn", "Kasa boyutu", `${board.form} anakart her ${box.form} kasaya sığmaz; kasanın ölçüsüne bakılmalı.`);
    else add("form", "problem", "Kasa boyutu", `${board.form} anakart ${box.form} kasaya sığmaz.`);
  }

  const power = powerEstimate(build);
  if (psu && power) {
    const detail = `Tahmini en yüksek çekiş ${power.draw} W, önerilen güç kaynağı en az ${power.recommended} W; seçilen ${psu.watt} W.`;
    if (psu.watt < power.draw * 1.15) add("power", "problem", "Güç kaynağı", detail);
    else if (psu.watt < power.recommended) add("power", "warn", "Güç kaynağı", detail);
    else add("power", "ok", "Güç kaynağı", detail);
  }
  return checks;
};

export type ScoreResult = { score: number; tier: string; gpu: number; cpu: number; balance: string | null };

const STORAGE_SCORE: Record<StorageKind, number> = { "NVMe Gen5": 100, "NVMe Gen4": 95, "NVMe Gen3": 85, "SATA SSD": 65, HDD: 30 };

/** The card's index the estimates use: the graphics card, or the processor's own graphics. */
const graphicsPerf = (build: Resolved) => (build.gpu ? build.gpu.perf : build.cpu?.igpu ? build.cpu.igpuPerf : 0);

export const systemScore = (build: Resolved): ScoreResult | null => {
  const { cpu, ram, storage } = build;
  if (!cpu || cpu.perf <= 0) return null;
  const gpu = Math.min(100, graphicsPerf(build) / 3.4);
  const cpuScore = Math.min(100, cpu.perf / 1.85);
  const memory = !ram ? 40 : ram.capacity >= 32 ? 100 : ram.capacity >= 16 ? 75 : 40;
  const drive = storage ? STORAGE_SCORE[storage.kind] : 30;
  const score = Math.max(1, Math.min(100, Math.round(0.6 * gpu + 0.3 * cpuScore + 0.05 * memory + 0.05 * drive)));
  const tier = score < 25 ? "Giriş Seviyesi" : score < 45 ? "Orta Seviye" : score < 70 ? "Üst Seviye" : "En Üst Seviye";
  let balance: string | null = null;
  if (gpu > 0 && gpu > cpuScore * 1.6) balance = "İşlemci, bu ekran kartını yüksek FPS hedeflerinde sınırlayabilir.";
  else if (gpu > 0 && cpuScore > gpu * 2.5) balance = "Ekran kartı, sistemin geri kalanına göre zayıf kalıyor.";
  return { score, tier, gpu: Math.round(gpu), cpu: Math.round(cpuScore), balance };
};

export type Resolution = "1080p" | "1440p" | "4K";
export type Preset = "orta" | "yuksek" | "ultra";
export const resolutions: Resolution[] = ["1080p", "1440p", "4K"];
export const presetLabels: Record<Preset, string> = { orta: "Orta", yuksek: "Yüksek", ultra: "Ultra" };

export type Game = {
  key: string;
  name: string;
  /** Short mark on the name card (no logos). */
  mark: string;
  genre: string;
  /** Average FPS on a GeForce RTX 3060 at 1080p, high settings, with a fast processor. */
  base: number;
  /** The FPS a Ryzen 5 5600 can feed in this game, whatever the card. */
  cpuCap: number;
  /** A frame limit the game sets itself. */
  cap?: number;
  /** Video memory (GB) the game wants at high settings for 1080p, 1440p, 4K. */
  vram: [number, number, number];
  /** System memory (GB) below which it stutters. */
  ram: number;
};

export const games: Game[] = [
  { key: "cs2", mark: "CS2", name: "Counter-Strike 2", genre: "Rekabetçi FPS", base: 220, cpuCap: 320, vram: [4, 6, 8], ram: 8 },
  { key: "valorant", mark: "VAL", name: "Valorant", genre: "Rekabetçi FPS", base: 380, cpuCap: 520, vram: [2, 3, 4], ram: 8 },
  { key: "lol", mark: "LoL", name: "League of Legends", genre: "MOBA", base: 330, cpuCap: 420, vram: [2, 2, 4], ram: 8 },
  { key: "fortnite", mark: "FN", name: "Fortnite", genre: "Battle Royale", base: 115, cpuCap: 210, vram: [6, 8, 10], ram: 16 },
  { key: "warzone", mark: "WZ", name: "Call of Duty: Warzone", genre: "Battle Royale", base: 100, cpuCap: 170, vram: [8, 10, 12], ram: 16 },
  { key: "apex", mark: "APEX", name: "Apex Legends", genre: "Battle Royale", base: 145, cpuCap: 230, cap: 300, vram: [6, 8, 10], ram: 16 },
  { key: "pubg", mark: "PUBG", name: "PUBG: Battlegrounds", genre: "Battle Royale", base: 135, cpuCap: 190, vram: [4, 6, 8], ram: 16 },
  { key: "r6", mark: "R6", name: "Rainbow Six Siege", genre: "Rekabetçi FPS", base: 240, cpuCap: 380, vram: [4, 6, 8], ram: 8 },
  { key: "gta5", mark: "GTA V", name: "GTA V", genre: "Açık Dünya", base: 125, cpuCap: 170, vram: [4, 6, 8], ram: 8 },
  { key: "rdr2", mark: "RDR2", name: "Red Dead Redemption 2", genre: "Açık Dünya", base: 68, cpuCap: 130, vram: [6, 8, 10], ram: 16 },
  { key: "cyberpunk", mark: "CP77", name: "Cyberpunk 2077", genre: "Aksiyon RYO", base: 62, cpuCap: 120, vram: [8, 10, 12], ram: 16 },
  { key: "eldenring", mark: "ER", name: "Elden Ring", genre: "Aksiyon RYO", base: 75, cpuCap: 110, cap: 60, vram: [6, 8, 10], ram: 16 },
  { key: "bg3", mark: "BG3", name: "Baldur's Gate 3", genre: "RYO", base: 88, cpuCap: 115, vram: [6, 8, 10], ram: 16 },
  { key: "forza5", mark: "FH5", name: "Forza Horizon 5", genre: "Yarış", base: 100, cpuCap: 180, vram: [6, 8, 10], ram: 16 },
  { key: "fc25", mark: "FC25", name: "EA Sports FC 25", genre: "Spor", base: 190, cpuCap: 260, vram: [4, 6, 8], ram: 8 },
  { key: "minecraft", mark: "MC", name: "Minecraft", genre: "Sandbox", base: 260, cpuCap: 300, vram: [2, 3, 4], ram: 8 },
];

const RES_FACTOR: Record<Resolution, number> = { "1080p": 1, "1440p": 0.68, "4K": 0.38 };
const PRESET_FACTOR: Record<Preset, number> = { orta: 1.35, yuksek: 1, ultra: 0.8 };
const VRAM_PRESET: Record<Preset, number> = { orta: 0.8, yuksek: 1, ultra: 1.25 };

export type FpsEstimate = { fps: number; limit: "gpu" | "cpu" | "cap"; notes: string[] };

/**
 * A rough FPS figure: the card's relative index scaled from a reference card, capped by what the processor can
 * feed, the game's own limit, and penalties for too little video or system memory. Not a measurement: drivers,
 * game updates, upscaling (DLSS / FSR), temperatures and background programs all move the real number.
 */
export const estimateFps = (game: Game, build: Resolved, resolution: Resolution, preset: Preset): FpsEstimate | null => {
  const { cpu, gpu, ram } = build;
  const perf = graphicsPerf(build);
  if (!cpu || cpu.perf <= 0 || perf <= 0) return null;
  const notes: string[] = [];
  let gpuFps = ((game.base * perf) / 100) * RES_FACTOR[resolution] * PRESET_FACTOR[preset];
  let cpuFps = ((game.cpuCap * cpu.perf) / 100) * (preset === "orta" ? 1.05 : 1);
  const index = resolutions.indexOf(resolution);
  const need = Math.round((game.vram[index] ?? game.vram[0]) * VRAM_PRESET[preset]);
  const have = gpu ? gpu.vram : 0;
  if (gpu && have < need) {
    gpuFps *= 0.75;
    notes.push(`Bu ayarda yaklaşık ${need} GB video belleği gerekir; kartta ${have} GB var, takılma olabilir.`);
  }
  if (!gpu) notes.push("Dahili grafikle hesaplandı; düşük ayarlar gerekebilir.");
  if (ram && ram.capacity < game.ram) {
    gpuFps *= 0.85;
    cpuFps *= 0.85;
    notes.push(`Bu oyun için en az ${game.ram} GB bellek önerilir.`);
  }
  let fps = Math.min(gpuFps, cpuFps);
  let limit: FpsEstimate["limit"] = gpuFps <= cpuFps ? "gpu" : "cpu";
  if (game.cap && fps > game.cap) {
    fps = game.cap;
    limit = "cap";
  }
  return { fps: Math.max(1, Math.round(fps)), limit, notes };
};

/** A part the panel added, as the server sends it (see server/api/lib/wizard.php). */
export type ServerPart = { id: string; slot: Slot; name: string; brand: string; equivalent?: string; custom?: boolean; [field: string]: unknown };

/**
 * The built-in catalog plus the panel's parts. A panel CPU or card borrows the estimate index of the built-in model
 * the admin named as its equivalent; when that model is gone it gets 0, which the estimates read as "no figure".
 */
export const mergeCatalog = (builtIn: PcPart[], custom: ServerPart[]): PcPart[] => {
  const byId = new Map(builtIn.map((part) => [part.id, part]));
  const extra = custom.flatMap((part): PcPart[] => {
    if (!SLOTS.includes(part.slot)) return [];
    const equivalent = part.equivalent ? byId.get(part.equivalent) : undefined;
    if (part.slot === "cpu") {
      const twin = equivalent?.slot === "cpu" ? equivalent : undefined;
      const igpu = typeof part.igpu === "string" && part.igpu !== "" ? part.igpu : null;
      return [{ ...part, slot: "cpu", igpu, perf: twin?.perf ?? 0, igpuPerf: igpu ? (twin?.igpuPerf || 8) : 0, year: twin?.year ?? 2024 } as PcPart];
    }
    if (part.slot === "gpu") return [{ ...part, slot: "gpu", perf: equivalent?.slot === "gpu" ? equivalent.perf : 0 } as PcPart];
    return [part as unknown as PcPart];
  });
  return [...builtIn, ...extra];
};

/** Would this part work with what is already chosen? The picker's "only compatible parts" filter. */
export const fitsBuild = (part: PcPart, build: Resolved): boolean => {
  const { cpu, board, ram, cooler } = build;
  const box = build.case;
  switch (part.slot) {
    case "cpu":
      return (!board || board.socket === part.socket) && (!ram || part.memory.includes(ram.memory)) && (!cooler || cooler.sockets.includes(part.socket));
    case "board":
      return (!cpu || cpu.socket === part.socket) && (!ram || ram.memory === part.memory) && (!box || CASE_FITS[box.form].fits.includes(part.form));
    case "ram":
      return board ? board.memory === part.memory : !cpu || cpu.memory.includes(part.memory);
    case "cooler":
      return !cpu || part.sockets.includes(cpu.socket);
    case "case":
      return !board || CASE_FITS[part.form].fits.includes(board.form);
    case "psu": {
      const power = powerEstimate(build);
      return !power || part.watt >= power.draw * 1.15;
    }
    default:
      return true;
  }
};

/** Problems a missing part solves (nothing to boot from, no picture), told apart from real incompatibilities. */
const MISSING_KEYS = ["missing", "display"];

/** The one-line summary: incompatibilities first, then missing parts, then warnings. */
export const buildVerdict = (checks: WizardCheck[]): { tone: CheckStatus; text: string } => {
  const problems = checks.filter((check) => check.status === "problem" && !MISSING_KEYS.includes(check.key)).length;
  const missing = checks.some((check) => check.status === "problem" && MISSING_KEYS.includes(check.key));
  const warnings = checks.filter((check) => check.status === "warn").length;
  if (problems) return { tone: "problem", text: `${problems} uyumsuzluk var` };
  if (missing) return { tone: "warn", text: "Eksik parça var" };
  if (warnings) return { tone: "warn", text: `${warnings} uyarı var` };
  return { tone: "ok", text: "Uyumsuzluk yok" };
};
