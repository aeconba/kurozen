/**
 * Minimum and recommended PC requirements for the wizard's games, as the publishers list them.
 * Only figures checked against an official page are filled in; a missing field reads "see the official page".
 * The panel can replace any game's entry (setting wizard_requirements) when a publisher updates its list.
 */

export type SpecKey = "os" | "cpu" | "gpu" | "ram" | "storage";
export type Spec = Partial<Record<SpecKey, string>>;
export type GameRequirements = {
  min?: Spec;
  rec?: Spec;
  /** A short remark: TPM, SSD, which edition, what the tier aims for. */
  note?: string;
  source: { label: string; url: string };
  /** Year and month the figures were last compared with the source: "2026-12". */
  checked: string;
};

export const SPEC_FIELDS: { key: SpecKey; label: string }[] = [
  { key: "os", label: "İşletim sistemi" },
  { key: "cpu", label: "İşlemci" },
  { key: "gpu", label: "Ekran kartı" },
  { key: "ram", label: "Bellek" },
  { key: "storage", label: "Depolama" },
];

const CHECKED = "2026-12";
const steam = (app: number) => ({ label: "Steam mağaza sayfası", url: `https://store.steampowered.com/app/${app}/` });

export const defaultRequirements: Record<string, GameRequirements> = {
  cs2: {
    min: {
      os: "Windows 10",
      cpu: "4 donanım iş parçacıklı işlemci, Intel Core i5 750 veya üstü",
      gpu: "1 GB video belleği, DirectX 11 ve Shader Model 5.0 destekli",
      ram: "8 GB",
      storage: "85 GB",
    },
    note: "Valve yalnızca en düşük gereksinimi yayımlıyor.",
    source: steam(730),
    checked: CHECKED,
  },
  valorant: {
    min: { os: "Windows 10 / 11 (64 bit)", gpu: "Ayrık kartta en az 1 GB video belleği", ram: "4 GB" },
    note: "Windows 11'de TPM 2.0 ve UEFI Güvenli Önyükleme gerekir. Riot işlemci ve kart listesini 30, 60 ve 144 FPS hedefleriyle veriyor.",
    source: { label: "Riot Games destek sayfası", url: "https://support.riotgames.com/en-us/valorant/support-tools/minimum-recommended-pc-specs" },
    checked: CHECKED,
  },
  lol: {
    source: {
      label: "Riot Games destek sayfası",
      url: "https://support.riotgames.com/en-us/league-of-legends/performance/minimum-and-recommended-system-requirements-league-of-legends",
    },
    checked: CHECKED,
  },
  fortnite: {
    min: { os: "Windows 10 22H2 (64 bit)", cpu: "Intel Core i3-3225 3,3 GHz", gpu: "Intel HD 4000 / AMD Radeon Vega 8", ram: "8 GB" },
    rec: {
      cpu: "Intel Core i5-7300U 3,5 GHz / AMD Ryzen 3 3300U",
      gpu: "NVIDIA GTX 960 / AMD R9 280 veya DX11 dengi (2 GB)",
      ram: "16 GB",
      storage: "NVMe SSD",
    },
    source: { label: "Epic Games yardım sayfası", url: "https://www.epicgames.com/help/en-US/c-44968506/c-0/a16548002" },
    checked: CHECKED,
  },
  warzone: {
    note: "Windows'ta TPM 2.0 ve Güvenli Önyükleme açık olmalı.",
    source: { label: "Activision destek sayfası", url: "https://support.activision.com/warzone-2/articles/pc-system-requirements-for-warzone-2" },
    checked: CHECKED,
  },
  apex: {
    min: { os: "Windows 10 (64 bit)", cpu: "Intel Core i3-6300 3,8 GHz / AMD FX-4350 4,2 GHz", gpu: "NVIDIA GeForce GTX 950 / AMD Radeon HD 7790 (2 GB)", ram: "6 GB", storage: "75 GB" },
    rec: { cpu: "Intel i5 3570K veya dengi", ram: "8 GB" },
    source: { label: "EA resmi sayfası", url: "https://www.ea.com/games/apex-legends/about/pc-system-requirements" },
    checked: CHECKED,
  },
  pubg: {
    source: steam(578080),
    checked: CHECKED,
  },
  r6: {
    min: {
      os: "Windows 10 / 11 (64 bit)",
      cpu: "AMD Ryzen 3 3100 / Intel Core i3-8100",
      gpu: "NVIDIA GTX 1650 4 GB / AMD RX 5500 XT 4 GB / Intel Arc A380 6 GB",
      ram: "8 GB",
      storage: "SSD",
    },
    note: "Ubisoft en düşük seviyeyi 1080p 60 FPS için veriyor; üst seviyeler resmi duyuruda.",
    source: { label: "Ubisoft duyurusu", url: "https://news.ubisoft.com/en-us/article/Q6vV50zv8shVQuC9y6VQI/rainbow-six-siege-pc-and-console-specs-updating-june-10" },
    checked: CHECKED,
  },
  gta5: {
    min: {
      os: "Windows 10",
      cpu: "Intel Core i7-4770 / AMD FX-9590",
      gpu: "NVIDIA GTX 1630 4 GB / AMD Radeon RX 6400 4 GB",
      ram: "8 GB",
      storage: "105 GB",
    },
    rec: {
      os: "Windows 11",
      cpu: "Intel Core i5-9600K / AMD Ryzen 5 3600",
      gpu: "NVIDIA RTX 3060 8 GB / AMD Radeon RX 6600 XT 8 GB",
      ram: "16 GB",
      storage: "SSD",
    },
    note: "GTA V Enhanced sürümünün gereksinimleridir; Rockstar güncellemelerle değişebileceğini belirtiyor.",
    source: steam(3240220),
    checked: CHECKED,
  },
  rdr2: {
    min: { os: "Windows 10 (64 bit)", cpu: "Intel Core i5-2500K / AMD FX-6300", gpu: "NVIDIA GTX 770 2 GB / AMD Radeon R9 280 3 GB", ram: "8 GB", storage: "150 GB" },
    rec: { os: "Windows 10 (64 bit)", cpu: "Intel Core i7-4770K / AMD Ryzen 5 1500X", gpu: "NVIDIA GTX 1060 6 GB / AMD Radeon RX 480 4 GB", ram: "12 GB", storage: "150 GB" },
    source: { label: "Rockstar destek sayfası", url: "https://support.rockstargames.com/articles/1LqwiYbHeiSyo3dtcVyS1N" },
    checked: CHECKED,
  },
  cyberpunk: {
    min: { cpu: "Intel Core i7-6700 / AMD Ryzen 5 1600", gpu: "NVIDIA GeForce GTX 1060 6 GB veya dengi", ram: "12 GB", storage: "SSD" },
    note: "2.0 güncellemesinden beri SSD şart; en düşük seviye 1080p düşük ayarda 30 FPS hedefler.",
    source: { label: "CD PROJEKT RED duyurusu", url: "https://www.cyberpunk.net/en/news/48271/update-on-system-requirements" },
    checked: CHECKED,
  },
  eldenring: {
    min: {
      os: "Windows 10 / 11",
      cpu: "Intel Core i5-8400 / AMD Ryzen 3 3300X",
      gpu: "NVIDIA GeForce GTX 1060 3 GB / AMD Radeon RX 580 4 GB",
      ram: "12 GB",
      storage: "60 GB",
    },
    rec: {
      os: "Windows 10 / 11",
      cpu: "Intel Core i7-8700K / AMD Ryzen 5 3600X",
      gpu: "NVIDIA GeForce GTX 1070 8 GB / AMD Radeon RX Vega 56 8 GB",
      ram: "16 GB",
      storage: "60 GB",
    },
    source: steam(1245620),
    checked: CHECKED,
  },
  bg3: {
    min: { os: "Windows 10 (64 bit)", cpu: "Intel i5-4690 / AMD FX 8350", gpu: "NVIDIA GTX 970 / AMD RX 480 (4 GB+)", ram: "8 GB", storage: "150 GB SSD" },
    rec: { os: "Windows 10 (64 bit)", cpu: "Intel i7 8700K / AMD Ryzen 5 3600", gpu: "NVIDIA RTX 2060 Super / AMD RX 5700 XT (8 GB+)", ram: "16 GB", storage: "150 GB SSD" },
    source: steam(1086940),
    checked: CHECKED,
  },
  forza5: {
    min: { os: "Windows 10", cpu: "Intel i5-4460 / AMD Ryzen 3 1200", gpu: "NVIDIA GTX 970 / AMD RX 470", ram: "8 GB", storage: "110 GB" },
    rec: { os: "Windows 10", cpu: "Intel i5-8400 / AMD Ryzen 5 1500X", gpu: "NVIDIA GTX 1070 / AMD RX 590", ram: "16 GB", storage: "110 GB" },
    source: steam(1551360),
    checked: CHECKED,
  },
  fc25: {
    min: { os: "Windows 10 (64 bit)", storage: "100 GB" },
    rec: { os: "Windows 10 (64 bit)", cpu: "AMD Ryzen 7 2700X / Intel Core i7 6700", gpu: "AMD RX 5600 XT / NVIDIA GTX 1660", ram: "12 GB", storage: "100 GB" },
    source: { label: "EA resmi sayfası", url: "https://www.ea.com/tr/games/ea-sports-fc/fc-25/system-requirements" },
    checked: CHECKED,
  },
  minecraft: {
    source: { label: "Minecraft yardım merkezi", url: "https://help.minecraft.net/" },
    checked: CHECKED,
  },
};

/** The panel's entry for a game when it has one, else the built-in entry. */
export const requirementsFor = (key: string, overrides: Record<string, GameRequirements>): GameRequirements | null =>
  overrides[key] ?? defaultRequirements[key] ?? null;

const MAX = 200;
const text = (value: unknown, field: string): string | undefined => {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") throw new Error(`${field} metin olmalı.`);
  const trimmed = value.trim();
  if (trimmed.length > MAX) throw new Error(`${field} en fazla ${MAX} karakter olabilir.`);
  return trimmed === "" ? undefined : trimmed;
};

const cleanSpec = (value: unknown, tier: string): Spec | undefined => {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "object") throw new Error(`${tier} geçersiz.`);
  const spec: Spec = {};
  for (const { key, label } of SPEC_FIELDS) {
    const cleaned = text((value as Record<string, unknown>)[key], label);
    if (cleaned) spec[key] = cleaned;
  }
  return Object.keys(spec).length > 0 ? spec : undefined;
};

/** The same checks the server makes (server/api/lib/wizard.php), so the panel can say what is wrong before sending. */
export const cleanRequirements = (input: { min?: unknown; rec?: unknown; note?: unknown; source?: unknown; checked?: unknown }): GameRequirements => {
  const source = (input.source ?? {}) as Record<string, unknown>;
  const url = text(source.url, "Kaynak adresi");
  if (!url || !/^https:\/\/[^\s/]+\.[^\s]+$/.test(url)) throw new Error("Kaynak adresi https:// ile başlamalı.");
  const label = text(source.label, "Kaynak adı") ?? "Resmi sayfa";
  if (typeof input.checked !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(input.checked)) throw new Error("Kontrol tarihi geçersiz.");
  const min = cleanSpec(input.min, "En düşük");
  const rec = cleanSpec(input.rec, "Önerilen");
  const note = text(input.note, "Not");
  return { ...(min && { min }), ...(rec && { rec }), ...(note && { note }), source: { label, url }, checked: input.checked };
};

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
/** "2026-12" → "Aralık 2026". */
export const checkedText = (checked: string) => {
  const [year = "", month = "0"] = checked.split("-");
  return `${MONTHS[Number(month) - 1] ?? ""} ${year}`.trim();
};
