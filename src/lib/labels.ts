import type { ListingCategory, ListingCondition, ListingStatus, OfferStatus } from "./types";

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
  "ekran-karti": "Ekran kartı",
  islemci: "İşlemci",
  anakart: "Anakart",
  ram: "RAM",
  depolama: "Depolama",
  "guc-kaynagi": "Güç kaynağı",
  kasa: "Kasa",
  diger: "Diğer",
};

export const categories = Object.keys(categoryLabel) as ListingCategory[];

/** 3D render of the category (studio shot on black). Also used as the sample listing photo. */
export const categoryImage = (category: ListingCategory) => `/kategoriler/${category}.webp`;

export const conditionLabel: Record<ListingCondition, string> = {
  "cok-iyi": "Çok iyi",
  iyi: "İyi",
  orta: "Orta",
};

export const conditions = Object.keys(conditionLabel) as ListingCondition[];

const priceFormatter = new Intl.NumberFormat("tr-TR", {
  style: "currency",
  currency: "TRY",
  maximumFractionDigits: 0,
});

export const formatPrice = (value: number) => priceFormatter.format(value);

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
