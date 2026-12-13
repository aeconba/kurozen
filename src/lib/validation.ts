import type { ListingStatus, OfferFields } from "./types";

/** Returns the 10-digit mobile number (5xxxxxxxxx) or null. */
export const normalizeTrPhone = (input: string): string | null => {
  let digits = input.replace(/[\s()\-.+]/g, "");
  if (!/^\d+$/.test(digits)) return null;
  if (digits.startsWith("90") && digits.length === 12) digits = digits.slice(2);
  if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);
  return /^5\d{9}$/.test(digits) ? digits : null;
};

/** Dial codes offered on the login screen. Türkiye is the default. */
export const dialCodes = [
  { code: "90", label: "Türkiye" },
  { code: "49", label: "Almanya" },
  { code: "31", label: "Hollanda" },
  { code: "44", label: "Birleşik Krallık" },
  { code: "994", label: "Azerbaycan" },
  { code: "7", label: "Rusya" },
  { code: "380", label: "Ukrayna" },
  { code: "1", label: "ABD / Kanada" },
] as const;

export const DEFAULT_DIAL_CODE = "90";

/**
 * Account phone numbers are stored as the 10-digit Turkish mobile number (5xxxxxxxxx)
 * or, for other countries, as "+<dial code><national number>".
 */
export const normalizePhone = (input: string, dialCode: string = DEFAULT_DIAL_CODE): string | null => {
  if (dialCode === DEFAULT_DIAL_CODE) return normalizeTrPhone(input);
  let digits = input.replace(/[\s()\-.]/g, "");
  if (digits.startsWith("+")) {
    if (!digits.startsWith(`+${dialCode}`)) return null;
    digits = digits.slice(dialCode.length + 1);
  }
  digits = digits.replace(/^0+/, "");
  return /^\d{6,12}$/.test(digits) ? `+${dialCode}${digits}` : null;
};

/**
 * A contact number on a form: a Turkish mobile (5xxxxxxxxx) or an international one ("+<7–15 digits>", as the server takes it), so an
 * account registered with a foreign number can use it as is.
 */
export const normalizeContactPhone = (input: string): string | null => {
  const tr = normalizeTrPhone(input);
  if (tr) return tr;
  const compact = input.replace(/[\s()\-.]/g, "");
  return /^\+[1-9]\d{6,14}$/.test(compact) ? compact : null;
};

const splitInternational = (phone: string) => {
  const match = [...dialCodes]
    .sort((a, b) => b.code.length - a.code.length)
    .find((dial) => phone.startsWith(`+${dial.code}`));
  const code = match?.code ?? phone.slice(1, 3);
  return { code, national: phone.slice(code.length + 1) };
};

export const formatTrPhone = (phone: string) => {
  if (phone.startsWith("+")) {
    const { code, national } = splitInternational(phone);
    return `+${code} ${(national.match(/\d{1,3}/g) ?? []).join(" ")}`;
  }
  return `0${phone.slice(0, 3)} ${phone.slice(3, 6)} ${phone.slice(6, 8)} ${phone.slice(8, 10)}`;
};

/** Same as formatTrPhone but with the international prefix, e.g. "+90 532 123 45 67". */
export const formatPhoneIntl = (phone: string) => (phone.startsWith("+") ? formatTrPhone(phone) : `+90 ${formatTrPhone(phone).slice(1)}`);

export const maskPhone = (phone: string) => {
  if (phone.startsWith("+")) {
    const { code, national } = splitInternational(phone);
    return `+${code} *** ${national.slice(-2)}`;
  }
  return `0${phone.slice(0, 3)} *** ** ${phone.slice(8, 10)}`;
};

export const phoneHref = (phone: string) => `tel:${phone.startsWith("+") ? phone : `+90${phone}`}`;

/** Reads a Turkish-formatted whole lira amount ("12.500", "12 500 ₺"). */
export const parsePrice = (input: string): number | null => {
  const cleaned = input.replace(/[₺\s.]/g, "").replace(/tl$/i, "");
  if (!/^\d+$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return value > 0 ? value : null;
};

export const emptyOfferFields = (): OfferFields => ({
  title: "",
  cpu: "",
  gpu: "",
  ram: "",
  storage: "",
  motherboard: "",
  psu: "",
  caseAndOther: "",
  usage: "",
  knownIssues: "",
  hasBox: false,
  hasInvoice: false,
  accessories: "",
  expectedPrice: "",
  description: "",
});

export type OfferFieldErrors = Partial<Record<keyof OfferFields | "photos", string>>;

const requiredOfferFields: Array<[keyof OfferFields, string]> = [
  ["title", "Sisteme kısa bir başlık ver."],
  ["cpu", "İşlemci modelini yaz."],
  ["gpu", "Ekran kartını yaz. Dahili grafik kullanıyorsan \"Dahili\" yazabilirsin."],
  ["ram", "RAM miktarını ve tipini yaz."],
  ["storage", "Depolama bilgisini yaz."],
  ["usage", "Kullanım durumunu kısaca anlat."],
];

export const OFFER_TEXT_LIMIT = 120;
export const OFFER_LONG_TEXT_LIMIT = 1000;

export const validateOfferFields = (fields: OfferFields, photoCount: number): OfferFieldErrors => {
  const errors: OfferFieldErrors = {};
  for (const [key, message] of requiredOfferFields) {
    const value = fields[key];
    if (typeof value === "string" && value.trim() === "") errors[key] = message;
  }
  if (fields.expectedPrice.trim() === "") {
    errors.expectedPrice = "Beklediğin fiyatı yaz.";
  } else if (parsePrice(fields.expectedPrice) === null) {
    errors.expectedPrice = "Fiyatı yalnızca rakamla yaz, örneğin 25.000.";
  }
  if (photoCount < 1) errors.photos = "En az bir fotoğraf ekle.";
  return errors;
};

export const ACCEPTED_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_PHOTO_MB = 10;
export const MAX_PHOTOS = 10;

export const validatePhotoFile = (file: { type: string; size: number; name: string }): string | null => {
  if (!(ACCEPTED_PHOTO_TYPES as readonly string[]).includes(file.type)) {
    return `${file.name}: yalnızca JPG, PNG veya WebP yükleyebilirsin.`;
  }
  if (file.size > MAX_PHOTO_MB * 1024 * 1024) {
    return `${file.name}: dosya ${MAX_PHOTO_MB} MB'tan büyük.`;
  }
  return null;
};

export type ListingDraftCheck = {
  title: string;
  summary: string;
  price: string;
  photoCount: number;
  status: ListingStatus;
};

export const validateListingDraft = (draft: ListingDraftCheck) => {
  const errors: Partial<Record<"title" | "summary" | "price" | "photos", string>> = {};
  if (draft.title.trim() === "") errors.title = "İlan başlığı gerekli.";
  if (draft.summary.trim() === "") errors.summary = "Kartta görünecek kısa özeti yaz.";
  if (parsePrice(draft.price) === null) errors.price = "Fiyatı rakamla yaz, örneğin 15.750.";
  if ((draft.status === "yayinda" || draft.status === "rezerve") && draft.photoCount === 0) {
    errors.photos = "Yayınlamak için en az bir fotoğraf ekle.";
  }
  return errors;
};

export type PartRequestDraft = { part: string; maxBudget: string; name: string; phone: string; consent: boolean };
export type PartRequestErrors = Partial<Record<"part" | "maxBudget" | "name" | "phone" | "consent", string>>;

export const validatePartRequest = (draft: PartRequestDraft): PartRequestErrors => {
  const errors: PartRequestErrors = {};
  if (draft.part.trim().length < 3) errors.part = "Aradığın parçayı yaz, örneğin RTX 3060 12 GB.";
  if (draft.maxBudget.trim() !== "" && parsePrice(draft.maxBudget) === null) {
    errors.maxBudget = "Bütçeyi rakamla yaz, örneğin 9.000. Bütçen yoksa boş bırak.";
  }
  if (draft.name.trim().length < 2) errors.name = "Adını yaz.";
  if (!normalizeContactPhone(draft.phone)) errors.phone = "Geçerli bir cep telefonu numarası yaz, örneğin 0532 123 45 67. Yurt dışı numarası için başına + ve ülke kodunu ekle.";
  if (!draft.consent) errors.consent = "Devam etmek için aydınlatma metnini okuduğunu onayla.";
  return errors;
};
