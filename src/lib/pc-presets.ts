import { partId, type Slot } from "./pc-catalog";
import type { Selection } from "./pc-wizard";

/**
 * Ready starting points for the wizard: whole, compatible builds a visitor can load with one click and then change
 * part by part. Chosen for balance, not for a price; the site lists no prices here.
 */
export type Preset = { key: string; title: string; text: string; selection: Selection };

const select = (names: Partial<Record<Slot, string>>): Selection =>
  Object.fromEntries(Object.entries(names).map(([slot, name]) => [slot, partId(name)]));

export const presets: Preset[] = [
  {
    key: "1080p",
    title: "1080p Oyun",
    text: "Rekabetçi oyunlarda yüksek FPS, AAA oyunlarda yüksek ayar.",
    selection: select({
      cpu: "AMD Ryzen 5 5600",
      board: "MSI MAG B550 Tomahawk",
      ram: "Kingston Fury Beast 16GB (2x8GB) DDR4-3200",
      gpu: "Radeon RX 6600",
      storage: "Crucial P3 Plus 1TB",
      psu: "Corsair CX650",
      case: "Corsair 4000D Airflow",
    }),
  },
  {
    key: "1440p",
    title: "1440p Oyun",
    text: "1440p yüksek ayarda akıcı oyun, rahat çoklu görev.",
    selection: select({
      cpu: "AMD Ryzen 5 7600",
      board: "MSI PRO B650M-A WiFi",
      ram: "Kingston Fury Beast 32GB (2x16GB) DDR5-6000",
      gpu: "GeForce RTX 4070 Super",
      storage: "WD Black SN770 1TB",
      psu: "Corsair RM750e",
      case: "Lian Li Lancool 216",
      cooler: "Deepcool AK400",
    }),
  },
  {
    key: "4k",
    title: "4K ve Yayın",
    text: "4K oyun, yayın ve video düzenleme için üst seviye.",
    selection: select({
      cpu: "AMD Ryzen 7 9800X3D",
      board: "ASUS TUF Gaming X870-Plus WiFi",
      ram: "G.Skill Trident Z5 RGB 32GB (2x16GB) DDR5-6000",
      gpu: "GeForce RTX 5080",
      storage: "Samsung 990 Pro 2TB",
      psu: "Corsair RM1000e",
      case: "Lian Li O11 Dynamic EVO",
      cooler: "Arctic Liquid Freezer III 360",
    }),
  },
];
