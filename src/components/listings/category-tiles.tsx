import {
  ChevronRight,
  Armchair,
  AudioLines,
  BatteryCharging,
  Box,
  Cable,
  CircleDot,
  CircuitBoard,
  Computer,
  Cpu,
  Fan,
  Gamepad2,
  Glasses,
  Gpu,
  HardDrive,
  HardDriveDownload,
  Headphones,
  Joystick,
  Keyboard,
  Laptop,
  MemoryStick,
  Mic,
  Monitor,
  MonitorSpeaker,
  MonitorUp,
  Mouse,
  Package,
  PcCase,
  PenTool,
  Plug,
  Printer,
  Radio,
  RectangleHorizontal,
  Router,
  Server,
  Smartphone,
  Speaker,
  Table2,
  Tablet,
  TabletSmartphone,
  Thermometer,
  Usb,
  Video,
  Watch,
  Webcam,
  Wifi,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { categoryGroups, categoryLabel } from "@/lib/labels";
import type { CategoryGroup, ListingCategory } from "@/lib/types";
import { cn } from "../ui/cn";

const categoryIcons: Record<ListingCategory, LucideIcon> = {
  "hazir-sistem": Computer,
  dizustu: Laptop,
  monitor: Monitor,
  "ekran-karti": Gpu,
  islemci: Cpu,
  anakart: CircuitBoard,
  ram: MemoryStick,
  depolama: HardDrive,
  "guc-kaynagi": Plug,
  kasa: PcCase,
  sogutma: Fan,
  klavye: Keyboard,
  mouse: Mouse,
  kulaklik: Headphones,
  mikrofon: Mic,
  hoparlor: Speaker,
  "web-kamerasi": Webcam,
  "ag-cihazi": Router,
  aksesuar: Cable,
  telefon: Smartphone,
  tablet: Tablet,
  "akilli-saat": Watch,
  konsol: Joystick,
  "oyun-kolu": Gamepad2,
  diger: Package,
  "mini-pc": Box,
  "all-in-one": MonitorSpeaker,
  "is-istasyonu": Server,
  fan: Fan,
  "ses-karti": AudioLines,
  "ag-karti": Wifi,
  "yakalama-karti": Video,
  kablo: Cable,
  termal: Thermometer,
  mousepad: RectangleHorizontal,
  "oyuncu-koltugu": Armchair,
  "oyuncu-masasi": Table2,
  "monitor-kolu": MonitorUp,
  "harici-depolama": HardDriveDownload,
  "usb-hub": Usb,
  "yayin-ekipmani": Radio,
  ups: BatteryCharging,
  yazici: Printer,
  "grafik-tablet": PenTool,
  "vr-gozluk": Glasses,
  direksiyon: CircleDot,
};

const groupIcons: Record<CategoryGroup, LucideIcon> = {
  bilgisayar: Computer,
  parca: Cpu,
  aksesuar: Headphones,
  mobil: TabletSmartphone,
  oyun: Gamepad2,
  diger: Package,
};

export const CategoryIcon = ({ category, className }: { category: ListingCategory; className?: string }) => {
  const Icon = categoryIcons[category] ?? Package;
  return <Icon className={className} strokeWidth={1.5} aria-hidden />;
};

export const GroupIcon = ({ group, className }: { group: CategoryGroup; className?: string }) => {
  const Icon = groupIcons[group];
  return <Icon className={className} strokeWidth={1.5} aria-hidden />;
};

/** Stand-in for a listing without a photo: the category's icon on the dark photo stage. */
export const CategoryPlaceholder = ({ category, className }: { category: ListingCategory; className?: string }) => (
  <span className={cn("absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#0d0d0e] text-white/45", className)}>
    <CategoryIcon category={category} className="size-10 sm:size-12" />
    <span className="text-[11px] font-medium uppercase tracking-[0.18em]">{categoryLabel[category]}</span>
  </span>
);

/** Small square with the category's icon (admin lists). */
export const CategoryChip = ({ category, className }: { category: ListingCategory; className?: string }) => (
  <span className={cn("grid shrink-0 place-items-center rounded-lg border border-line bg-surface text-fg", className)}>
    <CategoryIcon category={category} className="size-1/2" />
  </span>
);

/** The categories most people look for, as one-tap shortcuts under the group buttons. */
const popularCategories: ListingCategory[] = [
  "hazir-sistem",
  "dizustu",
  "ekran-karti",
  "islemci",
  "anakart",
  "ram",
  "monitor",
  "telefon",
  "konsol",
  "klavye",
];

/** Home page: compact group buttons (icon, name, count), then a row of popular categories. */
export const CategoryLinks = () => (
  <div>
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {categoryGroups
        .filter((group) => group.id !== "diger")
        .map((group) => (
          <li key={group.id} className="last:odd:col-span-2 sm:last:odd:col-span-1">
            <Link
              href={`/ilanlar/?grup=${group.id}`}
              className="group flex h-full items-center gap-3 rounded-xl border border-line bg-surface p-2.5 transition-colors sm:pr-3 duration-150 hover:border-fg"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-inverse text-inverse-fg">
                <GroupIcon group={group.id} className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 block font-display text-sm font-bold leading-tight">
                  {group.label.length > 18 ? group.short : group.label}
                </span>
                <span className="mt-0.5 block text-xs text-subtle">{group.categories.length} kategori</span>
              </span>
              <ChevronRight className="hidden size-4 shrink-0 text-subtle transition-transform sm:block duration-150 group-hover:translate-x-0.5 group-hover:text-fg" aria-hidden />
            </Link>
          </li>
        ))}
    </ul>
    <ul
      aria-label="Popüler kategoriler"
      className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden"
    >
      {popularCategories.map((category) => (
        <li key={category} className="shrink-0">
          <Link
            href={`/ilanlar/?kategori=${category}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-sm text-muted transition-colors duration-150 hover:border-fg hover:text-fg"
          >
            <CategoryIcon category={category} className="size-4" />
            {categoryLabel[category]}
          </Link>
        </li>
      ))}
    </ul>
  </div>
);
