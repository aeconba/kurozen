import type { BuildUsage, CategoryGroup, ListingCategory, ListingCondition, ListingStatus, OfferStatus } from "./types";

export const offerStatusLabel: Record<OfferStatus, string> = {
  inceleniyor: "İnceleniyor",
  "bilgi-bekleniyor": "Bilgi bekleniyor",
  "teklif-verildi": "Fiyat teklifi verildi",
  "kabul-edildi": "Kabul edildi",
  reddedildi: "Reddedildi",
};

export const offerStatuses = Object.keys(offerStatusLabel) as OfferStatus[];

export const listingStatusLabel: Record<ListingStatus, string> = {
  taslak: "Taslak",
  yayinda: "Yayında",
  rezerve: "Rezerve",
  satildi: "Satıldı",
  kaldirildi: "Yayından kaldırıldı",
};

export const listingStatuses = Object.keys(listingStatusLabel) as ListingStatus[];

export const categoryLabel: Record<ListingCategory, string> = {
  "hazir-sistem": "Hazır sistem",
  dizustu: "Dizüstü bilgisayar",
  monitor: "Monitör",
  "mini-pc": "Mini PC",
  "all-in-one": "All-in-One bilgisayar",
  "is-istasyonu": "İş istasyonu ve sunucu",
  "ekran-karti": "Ekran kartı",
  islemci: "İşlemci",
  anakart: "Anakart",
  ram: "RAM",
  depolama: "Depolama",
  "guc-kaynagi": "Güç kaynağı",
  kasa: "Kasa",
  sogutma: "Soğutma",
  fan: "Kasa fanı",
  "ses-karti": "Ses kartı",
  "ag-karti": "Ağ ve Wi-Fi kartı",
  "yakalama-karti": "Yayın (capture) kartı",
  kablo: "Kablo ve adaptör",
  termal: "Termal macun ve ped",
  klavye: "Klavye",
  mouse: "Mouse",
  kulaklik: "Kulaklık",
  mikrofon: "Mikrofon",
  hoparlor: "Hoparlör",
  "web-kamerasi": "Web kamerası",
  "ag-cihazi": "Modem ve ağ",
  mousepad: "Mousepad",
  "oyuncu-koltugu": "Oyuncu koltuğu",
  "oyuncu-masasi": "Oyuncu masası",
  "monitor-kolu": "Monitör kolu ve stand",
  "harici-depolama": "Harici disk ve USB bellek",
  "usb-hub": "USB hub ve dock",
  "yayin-ekipmani": "Yayın ekipmanı",
  ups: "UPS (kesintisiz güç)",
  yazici: "Yazıcı ve tarayıcı",
  "grafik-tablet": "Grafik tablet",
  aksesuar: "Diğer aksesuar",
  telefon: "Telefon",
  tablet: "Tablet",
  "akilli-saat": "Akıllı saat",
  konsol: "Oyun konsolu",
  "oyun-kolu": "Oyun kolu",
  "vr-gozluk": "VR gözlük",
  direksiyon: "Direksiyon seti",
  diger: "Diğer",
};

/** Categories in groups, in the order the site shows them. */
export const categoryGroups: ReadonlyArray<{ id: CategoryGroup; label: string; short: string; categories: ListingCategory[] }> = [
  { id: "bilgisayar", label: "Bilgisayarlar", short: "Bilgisayar", categories: ["hazir-sistem", "dizustu", "mini-pc", "all-in-one", "is-istasyonu", "monitor"] },
  {
    id: "parca",
    label: "Bilgisayar parçaları",
    short: "Parçalar",
    categories: ["ekran-karti", "islemci", "anakart", "ram", "depolama", "guc-kaynagi", "kasa", "sogutma", "fan", "ses-karti", "ag-karti", "yakalama-karti", "kablo", "termal"],
  },
  {
    id: "aksesuar",
    label: "Aksesuar ve çevre birimleri",
    short: "Aksesuar",
    categories: ["klavye", "mouse", "kulaklik", "mikrofon", "hoparlor", "web-kamerasi", "mousepad", "oyuncu-koltugu", "oyuncu-masasi", "monitor-kolu", "harici-depolama", "usb-hub", "yayin-ekipmani", "ups", "yazici", "grafik-tablet", "ag-cihazi", "aksesuar"],
  },
  { id: "mobil", label: "Telefon ve tablet", short: "Telefon ve tablet", categories: ["telefon", "tablet", "akilli-saat"] },
  { id: "oyun", label: "Konsol ve oyun", short: "Konsol", categories: ["konsol", "oyun-kolu", "vr-gozluk", "direksiyon"] },
  { id: "diger", label: "Diğer", short: "Diğer", categories: ["diger"] },
];

export const categories: ListingCategory[] = categoryGroups.flatMap((group) => group.categories);

export const categoryGroupIds = categoryGroups.map((group) => group.id);

export const groupOf = (category: ListingCategory) =>
  categoryGroups.find((group) => group.categories.includes(category)) ?? categoryGroups[categoryGroups.length - 1];

export const conditionLabel: Record<ListingCondition, string> = {
  "cok-iyi": "Çok iyi",
  iyi: "İyi",
  orta: "Orta",
};

export const conditions = Object.keys(conditionLabel) as ListingCondition[];

/** Short labels of the yes/no details ("Kutulu · Faturalı · Garantili"). */
export const listingExtraLabels = (listing: { hasBox?: boolean; hasInvoice?: boolean; warranty?: boolean }) =>
  [listing.hasBox && "Kutulu", listing.hasInvoice && "Faturalı", listing.warranty && "Üretici garantili"].filter(
    (label): label is string => Boolean(label),
  );

const priceFormatter = new Intl.NumberFormat("tr-TR", {
  style: "currency",
  currency: "TRY",
  maximumFractionDigits: 0,
});

export const formatPrice = (value: number) => priceFormatter.format(value);

export const buildUsageLabels: Record<BuildUsage, string> = {
  oyun: "Oyun",
  yayin: "Yayın ve içerik üretimi",
  ofis: "Ofis ve okul",
  tasarim: "Tasarım ve render",
  yazilim: "Yazılım geliştirme",
  diger: "Diğer",
};

const dateFormatter = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric" });
const dateTimeFormatter = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export const formatDate = (iso: string) => dateFormatter.format(new Date(iso));
export const formatDateTime = (iso: string) => dateTimeFormatter.format(new Date(iso));
