/**
 * PC Toplama Sihirbazı: the built-in parts catalog. Real models with the makers' published specs; no prices.
 *
 * `perf` on CPUs and GPUs is a rough relative gaming index (Ryzen 5 5600 = 100, GeForce RTX 3060 = 100), drawn
 * from public review averages and rounded. It feeds only the "tahmini" figures (score, FPS) and is never shown as a
 * measured result. `power` is the most a part draws under load (CPU package limit, GPU board power).
 */

export type Socket = "AM4" | "AM5" | "LGA1200" | "LGA1700" | "LGA1851";
export type MemoryType = "DDR4" | "DDR5";
export type BoardForm = "E-ATX" | "ATX" | "Micro-ATX" | "Mini-ITX";
export type CaseForm = "Full Tower" | "Mid Tower" | "Mini Tower (mATX)" | "Mini-ITX";
export type StorageKind = "NVMe Gen5" | "NVMe Gen4" | "NVMe Gen3" | "SATA SSD" | "HDD";
export type PsuRating = "80+ Standart" | "80+ Bronze" | "80+ Gold" | "80+ Platinum";

type Base = { id: string; name: string; brand: string; custom?: boolean };

export type CpuPart = Base & {
  slot: "cpu";
  socket: Socket;
  cores: number;
  threads: number;
  boostGhz: number;
  power: number;
  /** The built-in graphics' name, or null for "F" / "F"-like chips without one. */
  igpu: string | null;
  /** The built-in graphics' rough index on the GPU scale (RTX 3060 = 100). */
  igpuPerf: number;
  boxCooler: boolean;
  perf: number;
  memory: MemoryType[];
  year: number;
};
export type GpuPart = Base & { slot: "gpu"; vram: number; power: number; perf: number };
export type BoardPart = Base & { slot: "board"; socket: Socket; chipset: string; form: BoardForm; memory: MemoryType };
export type RamPart = Base & { slot: "ram"; memory: MemoryType; capacity: number; sticks: number; speed: number };
export type StoragePart = Base & { slot: "storage"; kind: StorageKind; capacity: number };
export type PsuPart = Base & { slot: "psu"; watt: number; rating: PsuRating; modular: "Tam modüler" | "Yarı modüler" | "Modüler değil" };
export type CasePart = Base & { slot: "case"; form: CaseForm };
export type CoolerPart = Base & { slot: "cooler"; kind: "Hava" | "Sıvı (AIO)"; sockets: Socket[] };

export type PcPart = CpuPart | GpuPart | BoardPart | RamPart | StoragePart | PsuPart | CasePart | CoolerPart;
export type Slot = PcPart["slot"];
export type PartOf<S extends Slot> = Extract<PcPart, { slot: S }>;

export const SLOTS: Slot[] = ["cpu", "board", "ram", "gpu", "storage", "psu", "case", "cooler"];
export const slotLabels: Record<Slot, string> = {
  cpu: "İşlemci",
  board: "Anakart",
  ram: "Bellek (RAM)",
  gpu: "Ekran Kartı",
  storage: "Depolama",
  psu: "Güç Kaynağı",
  case: "Kasa",
  cooler: "İşlemci Soğutucu",
};

export const partId = (name: string) =>
  name
    .toLocaleLowerCase("tr")
    .replace(/[ıİ]/g, "i")
    .replace(/[ğ]/g, "g")
    .replace(/[ü]/g, "u")
    .replace(/[ş]/g, "s")
    .replace(/[ö]/g, "o")
    .replace(/[ç]/g, "c")
    .replace(/\+/g, "-plus")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const ALL_SOCKETS: Socket[] = ["AM4", "AM5", "LGA1200", "LGA1700", "LGA1851"];

// name, cores, threads, boost GHz, power W, igpu, igpu index, box cooler, perf, year
type CpuRow = [string, number, number, number, number, string | null, number, boolean, number, number];
const cpuRows = (brand: string, socket: Socket, memory: MemoryType[], rows: CpuRow[]): CpuPart[] =>
  rows.map(([name, cores, threads, boostGhz, power, igpu, igpuPerf, boxCooler, perf, year]) => ({
    slot: "cpu", id: partId(name), name, brand, socket, memory, cores, threads, boostGhz, power, igpu, igpuPerf, boxCooler, perf, year,
  }));

const VEGA = "Radeon Graphics";
const UHD630 = "Intel UHD Graphics 630";
const UHD730 = "Intel UHD Graphics 730";
const UHD750 = "Intel UHD Graphics 750";
const UHD770 = "Intel UHD Graphics 770";
const ARC = "Intel Graphics";

export const cpus: CpuPart[] = [
  ...cpuRows("AMD", "AM4", ["DDR4"], [
    ["AMD Ryzen 5 1600", 6, 12, 3.6, 88, null, 0, true, 50, 2017],
    ["AMD Ryzen 7 1700", 8, 16, 3.7, 88, null, 0, true, 52, 2017],
    ["AMD Ryzen 5 2400G", 4, 8, 3.9, 88, "Radeon Vega 11", 12, true, 45, 2018],
    ["AMD Ryzen 5 3400G", 4, 8, 4.2, 88, "Radeon Vega 11", 14, true, 55, 2019],
    ["AMD Ryzen 5 3500X", 6, 6, 4.1, 88, null, 0, true, 70, 2019],
    ["AMD Ryzen 7 3800X", 8, 16, 4.5, 142, null, 0, true, 84, 2019],
    ["AMD Ryzen 5 2600", 6, 12, 3.9, 88, null, 0, true, 62, 2018],
    ["AMD Ryzen 7 2700X", 8, 16, 4.3, 142, null, 0, true, 68, 2018],
    ["AMD Ryzen 3 3100", 4, 8, 3.9, 88, null, 0, true, 62, 2020],
    ["AMD Ryzen 5 3600", 6, 12, 4.2, 88, null, 0, true, 78, 2019],
    ["AMD Ryzen 5 3600X", 6, 12, 4.4, 128, null, 0, true, 80, 2019],
    ["AMD Ryzen 7 3700X", 8, 16, 4.4, 88, null, 0, true, 82, 2019],
    ["AMD Ryzen 9 3900X", 12, 24, 4.6, 142, null, 0, true, 85, 2019],
    ["AMD Ryzen 5 4500", 6, 12, 4.1, 88, null, 0, true, 75, 2022],
    ["AMD Ryzen 5 5500", 6, 12, 4.2, 88, null, 0, true, 88, 2022],
    ["AMD Ryzen 5 5600", 6, 12, 4.4, 88, null, 0, true, 100, 2022],
    ["AMD Ryzen 5 5600X", 6, 12, 4.6, 88, null, 0, true, 103, 2020],
    ["AMD Ryzen 5 5600G", 6, 12, 4.4, 88, "Radeon Vega 7", 18, true, 88, 2021],
    ["AMD Ryzen 7 5700G", 8, 16, 4.6, 88, "Radeon Vega 8", 20, true, 95, 2021],
    ["AMD Ryzen 5 5500GT", 6, 12, 4.4, 88, "Radeon Vega 7", 18, true, 86, 2024],
    ["AMD Ryzen 5 5600GT", 6, 12, 4.6, 88, "Radeon Vega 7", 18, true, 90, 2024],
    ["AMD Ryzen 7 5700X", 8, 16, 4.6, 88, null, 0, false, 106, 2022],
    ["AMD Ryzen 7 5800X", 8, 16, 4.7, 142, null, 0, false, 110, 2020],
    ["AMD Ryzen 7 5700X3D", 8, 16, 4.1, 142, null, 0, false, 128, 2024],
    ["AMD Ryzen 7 5800X3D", 8, 16, 4.5, 142, null, 0, false, 135, 2022],
    ["AMD Ryzen 9 5900X", 12, 24, 4.8, 142, null, 0, false, 112, 2020],
    ["AMD Ryzen 9 5950X", 16, 32, 4.9, 142, null, 0, false, 114, 2020],
  ]),
  ...cpuRows("AMD", "AM5", ["DDR5"], [
    ["AMD Ryzen 5 7500F", 6, 12, 5.0, 88, null, 0, false, 125, 2023],
    ["AMD Ryzen 5 7600", 6, 12, 5.1, 88, VEGA, 8, true, 128, 2023],
    ["AMD Ryzen 5 7600X", 6, 12, 5.3, 142, VEGA, 8, false, 132, 2022],
    ["AMD Ryzen 7 7700", 8, 16, 5.3, 88, VEGA, 8, true, 135, 2023],
    ["AMD Ryzen 7 7700X", 8, 16, 5.4, 142, VEGA, 8, false, 138, 2022],
    ["AMD Ryzen 7 7800X3D", 8, 16, 5.0, 162, VEGA, 8, false, 165, 2023],
    ["AMD Ryzen 5 7600X3D", 6, 12, 4.7, 88, VEGA, 8, false, 150, 2024],
    ["AMD Ryzen 9 7900", 12, 24, 5.4, 88, VEGA, 8, true, 136, 2023],
    ["AMD Ryzen 9 7900X3D", 12, 24, 5.6, 162, VEGA, 8, false, 158, 2023],
    ["AMD Ryzen 9 7900X", 12, 24, 5.6, 230, VEGA, 8, false, 140, 2022],
    ["AMD Ryzen 9 7950X", 16, 32, 5.7, 230, VEGA, 8, false, 145, 2022],
    ["AMD Ryzen 9 7950X3D", 16, 32, 5.7, 162, VEGA, 8, false, 162, 2023],
    ["AMD Ryzen 5 8400F", 6, 12, 4.7, 88, null, 0, true, 112, 2024],
    ["AMD Ryzen 5 8600G", 6, 12, 5.0, 88, "Radeon 760M", 35, true, 115, 2024],
    ["AMD Ryzen 7 8700G", 8, 16, 5.1, 88, "Radeon 780M", 45, true, 120, 2024],
    ["AMD Ryzen 5 9600X", 6, 12, 5.4, 88, VEGA, 8, false, 140, 2024],
    ["AMD Ryzen 7 9700X", 8, 16, 5.5, 88, VEGA, 8, false, 145, 2024],
    ["AMD Ryzen 7 9800X3D", 8, 16, 5.2, 162, VEGA, 8, false, 185, 2024],
    ["AMD Ryzen 9 9900X", 12, 24, 5.6, 162, VEGA, 8, false, 148, 2024],
    ["AMD Ryzen 9 9950X", 16, 32, 5.7, 230, VEGA, 8, false, 152, 2024],
    ["AMD Ryzen 9 9950X3D", 16, 32, 5.7, 230, VEGA, 8, false, 180, 2025],
    ["AMD Ryzen 9 9900X3D", 12, 24, 5.5, 162, VEGA, 8, false, 178, 2025],
  ]),
  ...cpuRows("Intel", "LGA1200", ["DDR4"], [
    ["Intel Core i3-10100F", 4, 8, 4.3, 90, null, 0, true, 68, 2020],
    ["Intel Core i3-10100", 4, 8, 4.3, 90, UHD630, 6, true, 68, 2020],
    ["Intel Core i5-10400F", 6, 12, 4.3, 134, null, 0, true, 78, 2020],
    ["Intel Core i5-10400", 6, 12, 4.3, 134, UHD630, 6, true, 78, 2020],
    ["Intel Core i5-10500", 6, 12, 4.5, 134, UHD630, 6, true, 80, 2020],
    ["Intel Core i7-10700F", 8, 16, 4.8, 224, null, 0, true, 86, 2020],
    ["Intel Core i9-10850K", 10, 20, 5.2, 250, UHD630, 6, false, 91, 2020],
    ["Intel Core i5-10600K", 6, 12, 4.8, 182, UHD630, 6, false, 84, 2020],
    ["Intel Core i7-10700K", 8, 16, 5.1, 229, UHD630, 6, false, 88, 2020],
    ["Intel Core i9-10900K", 10, 20, 5.3, 250, UHD630, 6, false, 92, 2020],
    ["Intel Core i5-11400F", 6, 12, 4.4, 154, null, 0, true, 85, 2021],
    ["Intel Core i5-11400", 6, 12, 4.4, 154, UHD730, 8, true, 85, 2021],
    ["Intel Core i7-11700K", 8, 16, 5.0, 251, UHD750, 9, false, 96, 2021],
    ["Intel Core i5-11600K", 6, 12, 4.9, 224, UHD750, 9, false, 92, 2021],
    ["Intel Core i7-11700F", 8, 16, 4.9, 224, null, 0, true, 94, 2021],
    ["Intel Core i9-11900K", 8, 16, 5.3, 251, UHD750, 9, false, 98, 2021],
  ]),
  ...cpuRows("Intel", "LGA1700", ["DDR4", "DDR5"], [
    ["Intel Core i3-12100F", 4, 8, 4.3, 89, null, 0, true, 88, 2022],
    ["Intel Core i3-12100", 4, 8, 4.3, 89, UHD730, 8, true, 88, 2022],
    ["Intel Core i5-12400F", 6, 12, 4.4, 117, null, 0, true, 98, 2022],
    ["Intel Core i5-12400", 6, 12, 4.4, 117, UHD730, 8, true, 98, 2022],
    ["Intel Core i5-12600K", 10, 16, 4.9, 150, UHD770, 9, false, 110, 2021],
    ["Intel Core i7-12700K", 12, 20, 5.0, 190, UHD770, 9, false, 118, 2021],
    ["Intel Core i7-12700F", 12, 20, 4.9, 180, null, 0, true, 115, 2022],
    ["Intel Core i9-12900K", 16, 24, 5.2, 241, UHD770, 9, false, 124, 2021],
    ["Intel Core i5-13400F", 10, 16, 4.6, 148, null, 0, true, 104, 2023],
    ["Intel Core i3-13100F", 4, 8, 4.5, 89, null, 0, true, 92, 2023],
    ["Intel Core i5-13400", 10, 16, 4.6, 148, UHD730, 8, true, 104, 2023],
    ["Intel Core i5-13600KF", 14, 20, 5.1, 181, null, 0, false, 128, 2022],
    ["Intel Core i7-13700F", 16, 24, 5.2, 219, null, 0, true, 136, 2023],
    ["Intel Core i5-13600K", 14, 20, 5.1, 181, UHD770, 9, false, 128, 2022],
    ["Intel Core i7-13700K", 16, 24, 5.4, 253, UHD770, 9, false, 140, 2022],
    ["Intel Core i9-13900K", 24, 32, 5.8, 253, UHD770, 9, false, 148, 2022],
    ["Intel Core i5-14400F", 10, 16, 4.7, 148, null, 0, true, 107, 2024],
    ["Intel Core i3-14100F", 4, 8, 4.7, 110, null, 0, true, 95, 2024],
    ["Intel Core i5-14400", 10, 16, 4.7, 148, UHD730, 8, true, 107, 2024],
    ["Intel Core i5-14600KF", 14, 20, 5.3, 181, null, 0, false, 132, 2023],
    ["Intel Core i7-14700F", 20, 28, 5.4, 219, null, 0, true, 140, 2024],
    ["Intel Core i7-14700KF", 20, 28, 5.6, 253, null, 0, false, 144, 2023],
    ["Intel Core i5-14600K", 14, 20, 5.3, 181, UHD770, 9, false, 132, 2023],
    ["Intel Core i7-14700K", 20, 28, 5.6, 253, UHD770, 9, false, 144, 2023],
    ["Intel Core i9-14900K", 24, 32, 6.0, 253, UHD770, 9, false, 152, 2023],
  ]),
  ...cpuRows("Intel", "LGA1851", ["DDR5"], [
    ["Intel Core Ultra 5 245K", 14, 14, 5.2, 159, ARC, 15, false, 125, 2024],
    ["Intel Core Ultra 7 265K", 20, 20, 5.5, 250, ARC, 15, false, 138, 2024],
    ["Intel Core Ultra 7 265KF", 20, 20, 5.5, 250, null, 0, false, 138, 2024],
    ["Intel Core Ultra 9 285K", 24, 24, 5.7, 250, ARC, 15, false, 145, 2024],
  ]),
];

// name, VRAM GB, board power W, perf
type GpuRow = [string, number, number, number];
const gpuRows = (brand: string, rows: GpuRow[]): GpuPart[] =>
  rows.map(([name, vram, power, perf]) => ({ slot: "gpu", id: partId(name), name, brand, vram, power, perf }));

export const gpus: GpuPart[] = [
  ...gpuRows("NVIDIA", [
    ["GeForce GTX 970", 4, 145, 45],
    ["GeForce GTX 980", 4, 165, 52],
    ["GeForce GTX 980 Ti", 6, 250, 62],
    ["GeForce GT 1030", 2, 30, 14],
    ["GeForce GTX 1050", 2, 75, 26],
    ["GeForce GTX 1060 3GB", 3, 120, 45],
    ["GeForce GTX 1050 Ti", 4, 75, 33],
    ["GeForce GTX 1060 6GB", 6, 120, 50],
    ["GeForce GTX 1070", 8, 150, 63],
    ["GeForce GTX 1070 Ti", 8, 180, 70],
    ["GeForce GTX 1080", 8, 180, 77],
    ["GeForce GTX 1080 Ti", 11, 250, 98],
    ["GeForce GTX 1650", 4, 75, 40],
    ["GeForce GTX 1650 Super", 4, 100, 52],
    ["GeForce GTX 1660", 6, 120, 56],
    ["GeForce GTX 1660 Super", 6, 125, 63],
    ["GeForce GTX 1660 Ti", 6, 120, 64],
    ["GeForce RTX 2060", 6, 160, 82],
    ["GeForce RTX 2060 12GB", 12, 185, 88],
    ["GeForce RTX 2060 Super", 8, 175, 94],
    ["GeForce RTX 2070", 8, 175, 98],
    ["GeForce RTX 2070 Super", 8, 215, 110],
    ["GeForce RTX 2080", 8, 215, 118],
    ["GeForce RTX 2080 Super", 8, 250, 124],
    ["GeForce RTX 2080 Ti", 11, 250, 140],
    ["GeForce RTX 3050 8GB", 8, 130, 70],
    ["GeForce RTX 3050 6GB", 6, 70, 55],
    ["GeForce RTX 3060 12GB", 12, 170, 100],
    ["GeForce RTX 3060 Ti", 8, 200, 125],
    ["GeForce RTX 3070", 8, 220, 138],
    ["GeForce RTX 3070 Ti", 8, 290, 146],
    ["GeForce RTX 3080 10GB", 10, 320, 175],
    ["GeForce RTX 3080 Ti", 12, 350, 190],
    ["GeForce RTX 3090", 24, 350, 195],
    ["GeForce RTX 3090 Ti", 24, 450, 210],
    ["GeForce RTX 4060", 8, 115, 117],
    ["GeForce RTX 4060 Ti 8GB", 8, 160, 140],
    ["GeForce RTX 4060 Ti 16GB", 16, 165, 142],
    ["GeForce RTX 4070", 12, 200, 175],
    ["GeForce RTX 4070 Super", 12, 220, 205],
    ["GeForce RTX 4070 Ti", 12, 285, 222],
    ["GeForce RTX 4070 Ti Super", 16, 285, 240],
    ["GeForce RTX 4080", 16, 320, 265],
    ["GeForce RTX 4080 Super", 16, 320, 270],
    ["GeForce RTX 4090", 24, 450, 340],
    ["GeForce RTX 5060", 8, 145, 140],
    ["GeForce RTX 5050", 8, 130, 115],
    ["GeForce RTX 5060 Ti 8GB", 8, 180, 160],
    ["GeForce RTX 5060 Ti 16GB", 16, 180, 165],
    ["GeForce RTX 5070", 12, 250, 215],
    ["GeForce RTX 5070 Ti", 16, 300, 280],
    ["GeForce RTX 5080", 16, 360, 305],
    ["GeForce RTX 5090", 32, 575, 410],
  ]),
  ...gpuRows("AMD", [
    ["Radeon RX 570 8GB", 8, 150, 48],
    ["Radeon RX 580 8GB", 8, 185, 52],
    ["Radeon RX 590", 8, 225, 57],
    ["Radeon RX Vega 56", 8, 210, 68],
    ["Radeon RX Vega 64", 8, 295, 74],
    ["Radeon VII", 16, 300, 100],
    ["Radeon RX 5500 XT 8GB", 8, 130, 55],
    ["Radeon RX 5600 XT", 6, 150, 82],
    ["Radeon RX 5700", 8, 180, 92],
    ["Radeon RX 5700 XT", 8, 225, 102],
    ["Radeon RX 6500 XT", 4, 107, 50],
    ["Radeon RX 6400", 4, 53, 38],
    ["Radeon RX 6600", 8, 132, 110],
    ["Radeon RX 6600 XT", 8, 160, 125],
    ["Radeon RX 6650 XT", 8, 180, 130],
    ["Radeon RX 6700 XT", 12, 230, 150],
    ["Radeon RX 6750 XT", 12, 250, 158],
    ["Radeon RX 6800", 16, 250, 185],
    ["Radeon RX 6800 XT", 16, 300, 215],
    ["Radeon RX 6900 XT", 16, 300, 230],
    ["Radeon RX 6950 XT", 16, 335, 245],
    ["Radeon RX 7600", 8, 165, 128],
    ["Radeon RX 7600 XT", 16, 190, 135],
    ["Radeon RX 7700 XT", 12, 245, 180],
    ["Radeon RX 7800 XT", 16, 263, 215],
    ["Radeon RX 7900 GRE", 16, 260, 235],
    ["Radeon RX 7900 XT", 20, 315, 275],
    ["Radeon RX 7900 XTX", 24, 355, 310],
    ["Radeon RX 9060 XT 16GB", 16, 160, 170],
    ["Radeon RX 9060 XT 8GB", 8, 150, 160],
    ["Radeon RX 9070", 16, 220, 260],
    ["Radeon RX 9070 XT", 16, 304, 290],
  ]),
  ...gpuRows("Intel", [
    ["Intel Arc A380", 6, 75, 35],
    ["Intel Arc A580", 8, 185, 90],
    ["Intel Arc A750", 8, 225, 105],
    ["Intel Arc A770 16GB", 16, 225, 115],
    ["Intel Arc B570", 10, 150, 110],
    ["Intel Arc B580", 12, 190, 125],
  ]),
];

// name, chipset, form
type BoardRow = [string, string, BoardForm];
const boardRows = (socket: Socket, memory: MemoryType, rows: BoardRow[]): BoardPart[] =>
  rows.map(([name, chipset, form]) => ({ slot: "board", id: partId(name), name, brand: name.split(" ")[0] ?? "", socket, memory, chipset, form }));

export const boards: BoardPart[] = [
  ...boardRows("AM4", "DDR4", [
    ["MSI B450 Tomahawk Max", "B450", "ATX"],
    ["MSI B450M-A PRO Max", "B450", "Micro-ATX"],
    ["Gigabyte A520M S2H", "A520", "Micro-ATX"],
    ["Gigabyte B550M DS3H", "B550", "Micro-ATX"],
    ["MSI B550-A PRO", "B550", "ATX"],
    ["ASUS TUF Gaming B550M-Plus WiFi II", "B550", "Micro-ATX"],
    ["ASUS TUF Gaming X570-Plus WiFi", "X570", "ATX"],
    ["Gigabyte X570 Aorus Elite", "X570", "ATX"],
    ["Gigabyte B450M DS3H", "B450", "Micro-ATX"],
    ["ASRock B450M Steel Legend", "B450", "Micro-ATX"],
    ["ASRock A520M-HDV", "A520", "Micro-ATX"],
    ["MSI MAG B550 Tomahawk", "B550", "ATX"],
    ["ASUS TUF Gaming B550-Plus", "B550", "ATX"],
    ["ASUS ROG Strix B550-F Gaming", "B550", "ATX"],
    ["Gigabyte B550 Aorus Elite V2", "B550", "ATX"],
    ["ASRock B550M Pro4", "B550", "Micro-ATX"],
    ["MSI B550M PRO-VDH WiFi", "B550", "Micro-ATX"],
    ["ASUS ROG Strix B550-I Gaming", "B550", "Mini-ITX"],
    ["MSI MAG X570S Tomahawk Max WiFi", "X570", "ATX"],
  ]),
  ...boardRows("AM5", "DDR5", [
    ["Gigabyte A620M Gaming X", "A620", "Micro-ATX"],
    ["Gigabyte B650M DS3H", "B650", "Micro-ATX"],
    ["Gigabyte B650M Aorus Elite AX", "B650", "Micro-ATX"],
    ["ASUS Prime B650M-A AX II", "B650", "Micro-ATX"],
    ["MSI B650 Gaming Plus WiFi", "B650", "ATX"],
    ["MSI MAG B850M Mortar WiFi", "B850", "Micro-ATX"],
    ["Gigabyte X870 Aorus Elite WiFi7", "X870", "ATX"],
    ["MSI MPG X870E Carbon WiFi", "X870E", "ATX"],
    ["ASUS ROG Strix X870E-E Gaming WiFi", "X870E", "ATX"],
    ["ASRock A620M-HDV/M.2+", "A620", "Micro-ATX"],
    ["MSI PRO B650M-A WiFi", "B650", "Micro-ATX"],
    ["ASRock B650M Pro RS", "B650", "Micro-ATX"],
    ["ASUS TUF Gaming B650-Plus WiFi", "B650", "ATX"],
    ["Gigabyte B650 Aorus Elite AX", "B650", "ATX"],
    ["MSI MAG B650 Tomahawk WiFi", "B650", "ATX"],
    ["ASUS ROG Strix B650E-F Gaming WiFi", "B650E", "ATX"],
    ["ASUS ROG Strix B650E-I Gaming WiFi", "B650E", "Mini-ITX"],
    ["MSI MAG X670E Tomahawk WiFi", "X670E", "ATX"],
    ["ASUS ROG Strix X670E-E Gaming WiFi", "X670E", "ATX"],
    ["MSI MAG B850 Tomahawk Max WiFi", "B850", "ATX"],
    ["Gigabyte B850 Aorus Elite WiFi7", "B850", "ATX"],
    ["ASUS TUF Gaming X870-Plus WiFi", "X870", "ATX"],
  ]),
  ...boardRows("LGA1200", "DDR4", [
    ["Gigabyte B460M DS3H", "B460", "Micro-ATX"],
    ["MSI B460M-A PRO", "B460", "Micro-ATX"],
    ["Gigabyte B560M DS3H", "B560", "Micro-ATX"],
    ["ASUS TUF Gaming B560M-Plus WiFi", "B560", "Micro-ATX"],
    ["MSI Z490-A PRO", "Z490", "ATX"],
    ["ASRock H510M-HDV", "H510", "Micro-ATX"],
    ["ASUS Prime B560M-A", "B560", "Micro-ATX"],
    ["MSI MAG B560 Tomahawk WiFi", "B560", "ATX"],
    ["ASUS ROG Strix Z590-E Gaming WiFi", "Z590", "ATX"],
  ]),
  ...boardRows("LGA1700", "DDR4", [
    ["Gigabyte H610M S2H DDR4", "H610", "Micro-ATX"],
    ["Gigabyte B660M DS3H DDR4", "B660", "Micro-ATX"],
    ["MSI PRO B760M-P DDR4", "B760", "Micro-ATX"],
    ["ASRock B660M Pro RS", "B660", "Micro-ATX"],
    ["MSI PRO Z690-A DDR4", "Z690", "ATX"],
    ["Gigabyte B760M DS3H DDR4", "B760", "Micro-ATX"],
    ["MSI PRO B760M-A WiFi DDR4", "B760", "Micro-ATX"],
    ["ASUS Prime B760M-A WiFi D4", "B760", "Micro-ATX"],
    ["ASUS TUF Gaming B760-Plus WiFi D4", "B760", "ATX"],
  ]),
  ...boardRows("LGA1700", "DDR5", [
    ["MSI PRO B760M-A WiFi", "B760", "Micro-ATX"],
    ["Gigabyte B760M Gaming X AX", "B760", "Micro-ATX"],
    ["ASUS TUF Gaming Z790-Plus WiFi", "Z790", "ATX"],
    ["MSI PRO Z790-A WiFi", "Z790", "ATX"],
    ["Gigabyte B760 Aorus Elite AX", "B760", "ATX"],
    ["MSI MAG B760 Tomahawk WiFi", "B760", "ATX"],
    ["ASUS ROG Strix B760-I Gaming WiFi", "B760", "Mini-ITX"],
    ["MSI MAG Z790 Tomahawk WiFi", "Z790", "ATX"],
    ["ASUS ROG Strix Z790-E Gaming WiFi", "Z790", "ATX"],
  ]),
  ...boardRows("LGA1851", "DDR5", [
    ["MSI PRO B860M-A WiFi", "B860", "Micro-ATX"],
    ["Gigabyte Z890 Aorus Elite WiFi7", "Z890", "ATX"],
    ["Gigabyte B860M Aorus Elite WiFi6E", "B860", "Micro-ATX"],
    ["MSI MAG Z890 Tomahawk WiFi", "Z890", "ATX"],
    ["ASUS TUF Gaming Z890-Plus WiFi", "Z890", "ATX"],
  ]),
];

const ramKits = (brand: string, series: string, memory: MemoryType, speeds: number[], kits: [number, number][]): RamPart[] =>
  speeds.flatMap((speed) =>
    kits.map(([capacity, sticks]) => {
      const name = `${series} ${capacity}GB (${sticks}x${capacity / sticks}GB) ${memory}-${speed}`;
      return { slot: "ram" as const, id: partId(name), name, brand, memory, capacity, sticks, speed };
    }),
  );
const DDR4_KITS: [number, number][] = [[8, 1], [16, 2], [32, 2], [64, 2]];
const DDR5_KITS: [number, number][] = [[16, 2], [32, 2], [64, 2]];

export const rams: RamPart[] = [
  ...ramKits("Corsair", "Corsair Vengeance LPX", "DDR4", [3200, 3600], DDR4_KITS),
  ...ramKits("Kingston", "Kingston Fury Beast", "DDR4", [3200, 3600], DDR4_KITS),
  ...ramKits("G.Skill", "G.Skill Ripjaws V", "DDR4", [3200, 3600], DDR4_KITS),
  ...ramKits("TeamGroup", "TeamGroup T-Force Vulcan Z", "DDR4", [3200, 3600], DDR4_KITS),
  ...ramKits("Corsair", "Corsair Vengeance RGB Pro", "DDR4", [3200, 3600], [[16, 2], [32, 2]]),
  ...ramKits("Kingston", "Kingston Fury Renegade", "DDR4", [3600], [[16, 2], [32, 2]]),
  ...ramKits("Kingston", "Kingston ValueRAM", "DDR4", [2666, 3200], [[8, 1], [16, 1]]),
  ...ramKits("Corsair", "Corsair Vengeance", "DDR5", [5200, 6000, 6400], DDR5_KITS),
  ...ramKits("Kingston", "Kingston Fury Beast", "DDR5", [5200, 6000], DDR5_KITS),
  ...ramKits("G.Skill", "G.Skill Trident Z5 RGB", "DDR5", [6000, 6400], DDR5_KITS),
  ...ramKits("G.Skill", "G.Skill Flare X5", "DDR5", [6000], DDR5_KITS),
  ...ramKits("TeamGroup", "TeamGroup T-Force Delta RGB", "DDR5", [6000], DDR5_KITS),
  ...ramKits("Corsair", "Corsair Vengeance RGB", "DDR5", [6000], DDR5_KITS),
  ...ramKits("Crucial", "Crucial Pro", "DDR5", [5600], DDR5_KITS),
  ...ramKits("Kingston", "Kingston Fury Beast", "DDR5", [5600], DDR5_KITS),
];

const sizeLabel = (gb: number) => (gb >= 1000 ? `${gb / 1000}TB` : `${gb}GB`);
const drives = (brand: string, model: string, kind: StorageKind, sizes: number[]): StoragePart[] =>
  sizes.map((capacity) => {
    const name = `${model} ${sizeLabel(capacity)}`;
    return { slot: "storage", id: partId(name), name, brand, kind, capacity };
  });

export const storages: StoragePart[] = [
  ...drives("Samsung", "Samsung 9100 Pro", "NVMe Gen5", [1000, 2000, 4000]),
  ...drives("Crucial", "Crucial T700", "NVMe Gen5", [1000, 2000, 4000]),
  ...drives("Crucial", "Crucial T705", "NVMe Gen5", [1000, 2000, 4000]),
  ...drives("WD", "WD Black SN8100", "NVMe Gen5", [1000, 2000, 4000]),
  ...drives("Samsung", "Samsung 990 EVO Plus", "NVMe Gen4", [1000, 2000, 4000]),
  ...drives("WD", "WD Black SN7100", "NVMe Gen4", [500, 1000, 2000, 4000]),
  ...drives("WD", "WD Blue SN580", "NVMe Gen4", [500, 1000, 2000]),
  ...drives("Kingston", "Kingston NV3", "NVMe Gen4", [500, 1000, 2000]),
  ...drives("Crucial", "Crucial P310", "NVMe Gen4", [500, 1000, 2000]),
  ...drives("Seagate", "Seagate FireCuda 530", "NVMe Gen4", [500, 1000, 2000, 4000]),
  ...drives("Samsung", "Samsung 990 Pro", "NVMe Gen4", [1000, 2000, 4000]),
  ...drives("Samsung", "Samsung 990 EVO", "NVMe Gen4", [1000, 2000]),
  ...drives("Samsung", "Samsung 980 Pro", "NVMe Gen4", [500, 1000, 2000]),
  ...drives("WD", "WD Black SN850X", "NVMe Gen4", [1000, 2000, 4000]),
  ...drives("WD", "WD Black SN770", "NVMe Gen4", [500, 1000, 2000]),
  ...drives("Crucial", "Crucial P3 Plus", "NVMe Gen4", [500, 1000, 2000, 4000]),
  ...drives("Crucial", "Crucial T500", "NVMe Gen4", [500, 1000, 2000]),
  ...drives("Kingston", "Kingston NV2", "NVMe Gen4", [500, 1000, 2000]),
  ...drives("Kingston", "Kingston KC3000", "NVMe Gen4", [512, 1024, 2048]),
  ...drives("Lexar", "Lexar NM790", "NVMe Gen4", [1000, 2000, 4000]),
  ...drives("Samsung", "Samsung 970 EVO Plus", "NVMe Gen3", [250, 500, 1000, 2000]),
  ...drives("Samsung", "Samsung 980", "NVMe Gen3", [250, 500, 1000]),
  ...drives("WD", "WD Blue SN570", "NVMe Gen3", [250, 500, 1000]),
  ...drives("Crucial", "Crucial P3", "NVMe Gen3", [500, 1000, 2000, 4000]),
  ...drives("Samsung", "Samsung 870 EVO", "SATA SSD", [250, 500, 1000, 2000, 4000]),
  ...drives("Crucial", "Crucial MX500", "SATA SSD", [250, 500, 1000, 2000]),
  ...drives("Kingston", "Kingston A400", "SATA SSD", [240, 480, 960]),
  ...drives("Crucial", "Crucial BX500", "SATA SSD", [240, 480, 1000, 2000]),
  ...drives("WD", "WD Blue SA510", "SATA SSD", [250, 500, 1000, 2000]),
  ...drives("Samsung", "Samsung 860 EVO", "SATA SSD", [250, 500, 1000]),
  ...drives("Toshiba", "Toshiba P300 HDD", "HDD", [1000, 2000, 3000]),
  ...drives("Seagate", "Seagate BarraCuda HDD", "HDD", [1000, 2000, 4000]),
  ...drives("WD", "WD Blue HDD", "HDD", [1000, 2000, 4000]),
];

const psuLine = (brand: string, model: (watt: number) => string, watts: number[], rating: PsuRating, modular: PsuPart["modular"]): PsuPart[] =>
  watts.map((watt) => {
    const name = model(watt);
    return { slot: "psu", id: partId(name), name, brand, watt, rating, modular };
  });

export const psus: PsuPart[] = [
  ...psuLine("Corsair", (w) => `Corsair CX${w}`, [550, 650, 750], "80+ Bronze", "Modüler değil"),
  ...psuLine("Corsair", (w) => `Corsair RM${w}e`, [650, 750, 850, 1000], "80+ Gold", "Tam modüler"),
  ...psuLine("Corsair", (w) => `Corsair RM${w}x`, [850, 1000], "80+ Gold", "Tam modüler"),
  ...psuLine("Corsair", (w) => `Corsair HX${w}`, [1200], "80+ Platinum", "Tam modüler"),
  ...psuLine("Corsair", (w) => `Corsair CV${w}`, [450, 550, 650], "80+ Bronze", "Modüler değil"),
  ...psuLine("be quiet!", (w) => `be quiet! Straight Power 12 ${w}W`, [750, 850, 1000], "80+ Platinum", "Tam modüler"),
  ...psuLine("Gigabyte", (w) => `Gigabyte P${w}GM`, [750, 850], "80+ Gold", "Tam modüler"),
  ...psuLine("Super Flower", (w) => `Super Flower Leadex III Gold ${w}W`, [650, 750, 850], "80+ Gold", "Tam modüler"),
  ...psuLine("XPG", (w) => `XPG Core Reactor II ${w}W`, [650, 750, 850], "80+ Gold", "Tam modüler"),
  ...psuLine("Seasonic", (w) => `Seasonic Focus GX-${w}`, [550, 650, 750, 850, 1000], "80+ Gold", "Tam modüler"),
  ...psuLine("be quiet!", (w) => `be quiet! Pure Power 12 M ${w}W`, [550, 650, 750, 850, 1000], "80+ Gold", "Tam modüler"),
  ...psuLine("be quiet!", (w) => `be quiet! System Power 10 ${w}W`, [550, 650, 750], "80+ Bronze", "Modüler değil"),
  ...psuLine("MSI", (w) => `MSI MAG A${w}BN`, [550, 650, 750], "80+ Bronze", "Modüler değil"),
  ...psuLine("MSI", (w) => `MSI MAG A${w}GL PCIE5`, [750, 850], "80+ Gold", "Tam modüler"),
  ...psuLine("Cooler Master", (w) => `Cooler Master MWE ${w} Bronze V2`, [550, 650, 750], "80+ Bronze", "Modüler değil"),
  ...psuLine("Cooler Master", (w) => `Cooler Master MWE Gold ${w} V2`, [750, 850], "80+ Gold", "Tam modüler"),
  ...psuLine("Thermaltake", (w) => `Thermaltake Smart ${w}W`, [500, 600, 700], "80+ Standart", "Modüler değil"),
  ...psuLine("Thermaltake", (w) => `Thermaltake Toughpower GF A3 ${w}W`, [750, 850, 1050], "80+ Gold", "Tam modüler"),
  ...psuLine("Deepcool", (w) => `Deepcool PK${w}D`, [550, 650, 750], "80+ Bronze", "Modüler değil"),
  ...psuLine("Deepcool", (w) => `Deepcool PQ${w}M`, [850, 1000], "80+ Gold", "Tam modüler"),
  ...psuLine("NZXT", (w) => `NZXT C${w} Gold`, [850, 1200], "80+ Gold", "Tam modüler"),
];

const caseLine = (form: CaseForm, names: string[]): CasePart[] =>
  names.map((name) => ({ slot: "case", id: partId(name), name, brand: name.split(" ")[0] ?? "", form }));

export const cases: CasePart[] = [
  ...caseLine("Full Tower", ["Corsair 7000D Airflow", "Phanteks Enthoo Pro 2", "Fractal Design Define 7 XL", "Lian Li O11 Dynamic XL", "Fractal Design North XL", "Phanteks NV7"]),
  ...caseLine("Mid Tower", [
    "NZXT H5 Flow", "NZXT H7 Flow", "NZXT H9 Flow", "Corsair 3000D Airflow", "Corsair 4000D Airflow", "Corsair 5000D Airflow",
    "Lian Li Lancool 207", "Lian Li Lancool 216", "Lian Li O11 Dynamic EVO", "Lian Li O11 Vision", "Fractal Design North",
    "Fractal Design Pop Air", "Fractal Design Meshify 2 Compact", "Fractal Design Torrent", "Phanteks XT Pro", "Phanteks Eclipse G360A",
    "Montech AIR 903 Max", "Montech XR", "Montech Sky Two", "Cooler Master MasterBox TD500 Mesh V2", "be quiet! Pure Base 500DX",
    "be quiet! Pure Base 501", "Deepcool CH560", "Deepcool CC560", "Deepcool CH510", "Hyte Y60", "Antec NX410", "Antec DF700 Flux",
    "NZXT H6 Flow", "Lian Li Lancool III", "Montech King 95 Pro", "Corsair 3500X", "Phanteks XT View",
  ]),
  ...caseLine("Mini Tower (mATX)", ["Cooler Master MasterBox Q300L", "Thermaltake Versa H18", "Lian Li Lancool 205M", "Montech AIR 100 Lite", "Jonsbo D31", "Hyte Y40", "Deepcool CH360", "Jonsbo Z20", "ASUS Prime AP201"]),
  ...caseLine("Mini-ITX", ["Cooler Master NR200P", "Lian Li A4-H2O", "Fractal Design Terra", "Corsair 2000D Airflow", "Hyte Revolt 3", "Fractal Design Ridge"]),
];

const coolerLine = (kind: CoolerPart["kind"], sockets: Socket[], names: string[]): CoolerPart[] =>
  names.map((name) => ({ slot: "cooler", id: partId(name), name, brand: name.split(" ")[0] ?? "", kind, sockets }));

export const coolers: CoolerPart[] = [
  ...coolerLine("Hava", ALL_SOCKETS, [
    "Deepcool AK400", "Deepcool AK500", "Deepcool AK620", "Thermalright Assassin X 120 Refined SE", "Thermalright Peerless Assassin 120 SE",
    "Thermalright Phantom Spirit 120 SE", "Noctua NH-U12S redux", "Noctua NH-U12A", "Noctua NH-D15", "Noctua NH-D15 G2",
    "be quiet! Pure Rock 2", "be quiet! Dark Rock 4", "be quiet! Dark Rock Pro 5", "Cooler Master Hyper 212 Black Edition",
    "Deepcool AG400", "ID-Cooling SE-224-XTS", "Thermalright Phantom Spirit 120 EVO", "Thermalright Frost Commander 140",
  ]),
  ...coolerLine("Hava", ["AM4", "AM5", "LGA1700", "LGA1851"], ["Arctic Freezer 36"]),
  ...coolerLine("Hava", ["AM4", "AM5", "LGA1200"], ["Arctic Freezer 34 eSports DUO"]),
  ...coolerLine("Sıvı (AIO)", ALL_SOCKETS, [
    "Arctic Liquid Freezer II 240", "Arctic Liquid Freezer II 360", "NZXT Kraken 240", "NZXT Kraken 360", "Corsair iCUE H100i Elite Capellix XT",
    "Corsair iCUE H150i Elite Capellix XT", "Deepcool LE520", "Deepcool LT720", "Lian Li Galahad II Trinity 360",
    "Lian Li Galahad II Trinity 240", "Deepcool LS720", "ID-Cooling FrostFlow X 240", "MSI MAG CoreLiquid 240R V2",
  ]),
  ...coolerLine("Sıvı (AIO)", ["AM4", "AM5", "LGA1700", "LGA1851"], ["Arctic Liquid Freezer III 240", "Arctic Liquid Freezer III 280", "Arctic Liquid Freezer III 360"]),
];

export const builtInParts: PcPart[] = [...cpus, ...boards, ...rams, ...gpus, ...storages, ...psus, ...cases, ...coolers];
