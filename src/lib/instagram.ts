/**
 * Instagram Stüdyosu: what goes on a listing's images and caption. The drawing is in instagram-render.ts;
 * everything here is plain data, so it is tested without a canvas.
 *
 * Only the listing's own data is used: no slogan, no invented claims. The logo is drawn as the site shows it.
 */
import { displaySpecs } from "./listing-specs";
import { priceDrop } from "./domain";
import { hasReport, warrantyLabel } from "./inspection";
import { categoryLabel, conditionLabel, formatPrice } from "./labels";
import { site } from "./site-config";
import type { Inspection, Listing, ListingCategory } from "./types";

export type StudioFormat = "hikaye" | "gonderi" | "kare";
export const FORMATS: Record<StudioFormat, { label: string; ratio: string; width: number; height: number }> = {
  hikaye: { label: "Hikâye", ratio: "9:16", width: 1080, height: 1920 },
  gonderi: { label: "Gönderi", ratio: "4:5", width: 1080, height: 1350 },
  kare: { label: "Kare", ratio: "1:1", width: 1080, height: 1080 },
};

export type StudioTemplate = "vitrin" | "teknik" | "kampanya" | "satildi";
export const TEMPLATES: Record<StudioTemplate, { label: string; text: string }> = {
  vitrin: { label: "Vitrin", text: "Büyük fotoğraf, fiyat ve üç ana bilgi." },
  teknik: { label: "Teknik", text: "Özellik listesi, kondisyon, garanti ve kontrol raporu." },
  kampanya: { label: "Fiyat düştü", text: "Eski fiyat çizili, indirim yüzdesi ve yeni fiyat büyük." },
  satildi: { label: "Satıldı", text: "Ürün, büyük SATILDI yazısı ve \"benzerini arıyorsan yaz\" çağrısı; fiyat yazmaz." },
};

/** When each template that depends on the listing opens, for the note under the choices. */
export const TEMPLATE_RULES: Partial<Record<StudioTemplate, string>> = {
  kampanya: "Fiyat düştü şablonu son 14 günde fiyatı düşen, satılmamış ilanda açılır.",
  satildi: "Satıldı şablonu satılan ilanda açılır.",
};

/** Why a template cannot be used for this listing, or null when it can. */
export const templateOff = (listing: Listing, template: StudioTemplate, now: Date): string | null => {
  const sold = listing.status === "satildi";
  if (template === "satildi" && !sold) return "Yalnızca satılan ilanda açılır.";
  if (template === "kampanya" && sold) return "Satılan ilanda kapalı.";
  if (template === "kampanya" && !priceDrop(listing, now)) return "Son 14 günde fiyatı düşmeyen ilanda kapalı.";
  return null;
};

/** The template the studio opens on: a sold listing gets Satıldı, a recent price drop Fiyat düştü, the rest Vitrin. */
export const defaultTemplate = (listing: Listing, now: Date): StudioTemplate =>
  templateOff(listing, "satildi", now) === null ? "satildi" : templateOff(listing, "kampanya", now) === null ? "kampanya" : "vitrin";

export const statusBand = (listing: Listing): "SATILDI" | "REZERVE" | null =>
  listing.status === "satildi" ? "SATILDI" : listing.status === "rezerve" ? "REZERVE" : null;

export type Fact = { label: string; value: string };

/** The listing's details as its page lists them (each once, see listing-specs), without "no" answers. */
export const keyFacts = (listing: Listing, max: number): Fact[] => displaySpecs(listing, { skipNo: true }).slice(0, max);

export const reportCounts = (inspection: Inspection) => ({
  total: inspection.items.length,
  ok: inspection.items.filter((item) => item.result === "ok").length,
  note: inspection.items.filter((item) => item.result === "note").length,
  fail: inspection.items.filter((item) => item.result === "fail").length,
});

export type SlideKind = "kapak" | "teknik" | "rapor" | "fotograflar" | "iletisim";
export const SLIDE_LABELS: Record<SlideKind, string> = {
  kapak: "Kapak",
  teknik: "Teknik özellikler",
  rapor: "Kontrol raporu",
  fotograflar: "Fotoğraflar",
  iletisim: "İletişim",
};

/** A carousel post: cover, specs, the report when there is one, more photos when there are, and where to write. */
export const carouselSlides = (listing: Listing): SlideKind[] => [
  "kapak",
  "teknik",
  ...(hasReport(listing) ? (["rapor"] as const) : []),
  ...(listing.photos.length >= 2 ? (["fotograflar"] as const) : []),
  "iletisim",
];

const categoryTags: Partial<Record<ListingCategory, string[]>> = {
  "hazir-sistem": ["oyunbilgisayarı", "gamingpc", "pcbuild", "masaüstübilgisayar"],
  dizustu: ["laptop", "dizüstübilgisayar", "oyunlaptopu"],
  monitor: ["monitör", "gamingmonitor"],
  "ekran-karti": ["ekrankartı", "gpu", "pcparça"],
  islemci: ["işlemci", "cpu", "pcparça"],
  anakart: ["anakart", "pcparça"],
  ram: ["ram", "pcparça"],
  depolama: ["ssd", "depolama", "pcparça"],
  "guc-kaynagi": ["psu", "güçkaynağı", "pcparça"],
  kasa: ["pckasa", "pcbuild"],
  sogutma: ["sıvısoğutma", "pcbuild"],
  klavye: ["mekanikklavye", "gamingklavye"],
  mouse: ["gamingmouse", "oyuncumouse"],
  kulaklik: ["kulaklık", "gamingheadset"],
  mikrofon: ["mikrofon", "yayınekipmanı"],
  hoparlor: ["hoparlör"],
  "web-kamerasi": ["webkamerası", "yayınekipmanı"],
  "ag-cihazi": ["modem", "router"],
  telefon: ["ikincieltelefon", "telefon"],
  tablet: ["tablet", "ikinciltablet"],
  "akilli-saat": ["akıllısaat"],
  konsol: ["oyunkonsolu", "konsol"],
  "oyun-kolu": ["gamepad", "oyunkolu"],
  "mini-pc": ["minipc", "pcbuild"],
  "all-in-one": ["allinone", "masaüstübilgisayar"],
  "is-istasyonu": ["workstation", "sunucu"],
  fan: ["kasafanı", "pcbuild"],
  "ses-karti": ["seskartı", "pcparça"],
  "ag-karti": ["wifikartı", "pcparça"],
  "yakalama-karti": ["capturekartı", "yayınekipmanı"],
  kablo: ["kablo", "pcparça"],
  termal: ["termalmacun", "pcparça"],
  mousepad: ["mousepad", "gamingsetup"],
  "oyuncu-koltugu": ["oyuncukoltuğu", "gamingsetup"],
  "oyuncu-masasi": ["oyuncumasası", "gamingsetup"],
  "monitor-kolu": ["monitörkolu", "gamingsetup"],
  "harici-depolama": ["haricidisk", "depolama"],
  "usb-hub": ["usbhub", "dock"],
  "yayin-ekipmani": ["yayınekipmanı", "streamsetup"],
  ups: ["ups", "kesintisizgüç"],
  yazici: ["yazıcı"],
  "grafik-tablet": ["grafiktablet", "çizimtableti"],
  "vr-gozluk": ["vr", "sanalgerçeklik"],
  direksiyon: ["direksiyonseti", "simracing"],
};

/** Turkish words are written lower case already; brand and model names are Latin ("MSI" is #msi, not #msı). */
const tag = (text: string) => `#${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "")}`;

/** Model names Instagram users search: rtx3060ti, rx6600, ryzen5, i5. */
const modelTags = (listing: Listing): string[] => {
  const text = [listing.title, listing.attributes?.gpuModel, listing.attributes?.cpuModel].filter((value) => typeof value === "string").join(" ");
  const found: string[] = [];
  for (const match of text.matchAll(/\b(RTX|GTX|RX|Arc)\s?([A-Z]?\d{3,4})(\s?(?:Ti|XT|XTX|Super))?\b/gi)) found.push(`${match[1]}${match[2]}${match[3] ?? ""}`);
  for (const match of text.matchAll(/\bRyzen\s?([3579])\b/gi)) found.push(`ryzen${match[1]}`);
  for (const match of text.matchAll(/\b(i[3579])-\d{4,5}/gi)) found.push(match[1]!);
  for (const match of text.matchAll(/\b(iPhone\s?\d{1,2}(?:\s?Pro(?:\s?Max)?)?|PS5|PS4|Xbox Series [XS])\b/gi)) found.push(match[1]!);
  return found;
};

/** At most 15 tags: the shop and the area first, then the category, the brand and the model. */
export const hashtags = (listing: Listing): string[] => {
  const list = [
    "kurozengear",
    "antalya",
    "ikinciel",
    "antalyaikinciel",
    ...(categoryTags[listing.category] ?? ["teknoloji"]),
    ...(listing.brand ? [listing.brand] : []),
    ...modelTags(listing),
  ].map(tag);
  return [...new Set(list)].filter((item) => item.length > 2).slice(0, 15);
};

/** The post text: what it is, the price, the key facts, the warranty and report, the area, the link, the tags. */
export const caption = (listing: Listing, url: string, now: Date): string => {
  const band = statusBand(listing);
  const drop = priceDrop(listing, now);
  const warranty = warrantyLabel(listing.kzWarrantyDays);
  const facts = keyFacts(listing, 6);
  const report = listing.inspection && hasReport(listing) ? reportCounts(listing.inspection) : null;
  const lines = [
    band ? `${band} · ${listing.title}` : listing.title,
    `${formatPrice(listing.price)} · ${conditionLabel[listing.condition]} · ${categoryLabel[listing.category]}`,
    ...(drop ? [`Fiyat düştü: ${formatPrice(drop.from)} → ${formatPrice(drop.to)}`] : []),
    "",
    ...facts.map((fact) => `• ${fact.label}: ${fact.value}`),
    ...(facts.length ? [""] : []),
    ...(warranty ? [`✓ ${warranty}`] : []),
    ...(report ? [`✓ Kontrol raporu: ${report.total} kontrol, ${report.ok} sorunsuz`] : []),
    `${site.serviceArea} · elden teslim`,
    "",
    band === "SATILDI" ? "Benzerleri için takipte kal; aradığın ürün için DM at." : "Bilgi ve görme randevusu için DM at ya da ilana göz at:",
    url,
    "",
    hashtags(listing).join(" "),
  ];
  return lines.join("\n");
};
