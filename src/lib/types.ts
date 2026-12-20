import type { Visit } from "./visits";

export type OfferStatus = "inceleniyor" | "bilgi-bekleniyor" | "teklif-verildi" | "kabul-edildi" | "reddedildi";

export type ListingStatus = "taslak" | "yayinda" | "rezerve" | "satildi" | "kaldirildi";

export type ListingCategory =
  // Bilgisayarlar
  | "hazir-sistem"
  | "dizustu"
  | "monitor"
  | "mini-pc"
  | "all-in-one"
  | "is-istasyonu"
  // Bilgisayar parçaları
  | "ekran-karti"
  | "islemci"
  | "anakart"
  | "ram"
  | "depolama"
  | "guc-kaynagi"
  | "kasa"
  | "sogutma"
  | "fan"
  | "ses-karti"
  | "ag-karti"
  | "yakalama-karti"
  | "kablo"
  | "termal"
  // Aksesuar ve çevre birimleri
  | "klavye"
  | "mouse"
  | "kulaklik"
  | "mikrofon"
  | "hoparlor"
  | "web-kamerasi"
  | "ag-cihazi"
  | "mousepad"
  | "oyuncu-koltugu"
  | "oyuncu-masasi"
  | "monitor-kolu"
  | "harici-depolama"
  | "usb-hub"
  | "yayin-ekipmani"
  | "ups"
  | "yazici"
  | "grafik-tablet"
  | "aksesuar"
  // Telefon ve tablet
  | "telefon"
  | "tablet"
  | "akilli-saat"
  // Konsol ve oyun
  | "konsol"
  | "oyun-kolu"
  | "vr-gozluk"
  | "direksiyon"
  | "diger";

export type CategoryGroup = "bilgisayar" | "parca" | "aksesuar" | "mobil" | "oyun" | "diger";

export type ListingCondition = "cok-iyi" | "iyi" | "orta";

/**
 * A photo is a static file (sample images), a blob kept in this browser's IndexedDB (drafts and the demo build),
 * or a photo on the server. `key` is never stored on the server: the browser adds it to show a customer their
 * own private offer photos.
 */
export type Photo =
  | { kind: "url"; src: string; alt: string }
  | { kind: "stored"; id: string; alt: string }
  | { kind: "server"; id: string; alt: string; key?: string };

/** One check of the inspection report: the admin writes what was measured and how it went. */
export type InspectionItem = {
  id: string;
  label: string;
  result: "ok" | "note" | "fail";
  value?: string;
  note?: string;
};

/** Kurozen inspection report, public on the listing. Only checks that were actually done are in it. */
export type Inspection = {
  /** YYYY-MM-DD */
  checkedAt: string;
  checkedBy: string;
  items: InspectionItem[];
  /** Screens of the tests (stress test, SMART, battery…). */
  photos: Photo[];
  summary?: string;
};

export type OfferFields = {
  title: string;
  cpu: string;
  gpu: string;
  ram: string;
  storage: string;
  motherboard: string;
  psu: string;
  caseAndOther: string;
  usage: string;
  knownIssues: string;
  hasBox: boolean;
  hasInvoice: boolean;
  accessories: string;
  expectedPrice: string;
  description: string;
};

/** "satici-karari": the seller accepted or declined our price offer ("teklif-verildi"). */
export type OfferEventKind = "olusturuldu" | "durum" | "kullanici-yaniti" | "satici-karari" | "dahili-not";

export type OfferEvent = {
  id: string;
  at: string;
  kind: OfferEventKind;
  status?: OfferStatus;
  /** Message shown to the seller (for "durum" and "kullanici-yaniti" events). */
  message?: string;
  /** Internal note, only visible in the admin panel. */
  note?: string;
  photos?: Photo[];
  /** Our price on "teklif-verildi" / "kabul-edildi" status events, kept so the history shows each offer. */
  price?: number;
};

/** The listing a seller wants in exchange: the server's copy from when the offer was sent. */
export type OfferTrade = { listingId: string; listingTitle: string; listingPrice: number };

/** The exchange listing as it is now (read-only; "yok" once deleted). Price only while it is on sale. */
export type TradeListing = { title: string; price: number | null; status: ListingStatus | "yok" };

export type Offer = {
  id: string;
  number: string;
  ownerPhone: string;
  createdAt: string;
  updatedAt: string;
  status: OfferStatus;
  fields: OfferFields;
  photos: Photo[];
  quotedPrice: number | null;
  events: OfferEvent[];
  isSample: boolean;
  /** Set by the server when the offer was sent from an SMS-verified session. */
  phoneVerified?: boolean;
  trade?: OfferTrade;
  tradeListing?: TradeListing;
};

export type ListingSpec = { label: string; value: string };

export type Listing = {
  id: string;
  title: string;
  category: ListingCategory;
  condition: ListingCondition;
  price: number;
  summary: string;
  description: string;
  specs: ListingSpec[];
  photos: Photo[];
  status: ListingStatus;
  featured: boolean;
  /** Optional details for the filters. Older listings have none of them. */
  brand?: string;
  hasBox?: boolean;
  hasInvoice?: boolean;
  /** The maker's warranty is still running. */
  warranty?: boolean;
  /** Category details from the template (src/lib/attributes.ts). All optional. */
  attributes?: Record<string, string | number | boolean>;
  inspection?: Inspection;
  /** Kurozen warranty from the day of handover; 0 means sold as is. Older listings have none. */
  kzWarrantyDays?: number;
  /** The price before the last drop, and when it dropped. Set when saving, never typed in. */
  previousPrice?: number;
  priceDroppedAt?: string;
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
  soldAt: string | null;
};

export type Interest = {
  id: string;
  listingId: string;
  listingTitle: string;
  name: string;
  phone: string;
  message: string;
  createdAt: string;
  handled: boolean;
  /** The times the visitor picked for coming to see the item, and what the admin decided. */
  visit?: Visit;
  /** Left while the listing was reserved: waiting in line for it. */
  queued?: boolean;
  /** Set by the server when the number is the visitor's SMS-verified one. */
  phoneVerified?: boolean;
  /**
   * "Birlikte almak istiyorum": every listing of a combined request, as it was when sent (the first one is
   * `listingId`). Absent on an ordinary interest.
   */
  bundle?: BundleItem[];
  /** The package price the admin offers for the whole bundle. */
  bundleQuote?: BundleQuote;
};

export type BundleItem = { listingId: string; title: string; price: number };
export type BundleQuote = { price: number; note: string; at: string };

/** "Bu parçayı arıyorum": a visitor asks to be told when a part comes in. */
export type PartRequest = {
  id: string;
  /** What the visitor is looking for, in their own words. */
  part: string;
  category: ListingCategory;
  /** Highest price the visitor would pay, in TRY. */
  maxBudget: number | null;
  note: string;
  name: string;
  /** 10-digit 5xxxxxxxxx; also links the request to the visitor's account. */
  phone: string;
  createdAt: string;
  handled: boolean;
  /** Set by the server when the request was left from an SMS-verified session. */
  phoneVerified?: boolean;
};

/** Per-listing counters. Only real events are counted; nothing is seeded. */
export type ListingStats = { views: number; favorites: number };

/** "Bana sistem topla": what the computer is for. */
export type BuildUsage = "oyun" | "yayin" | "ofis" | "tasarim" | "yazilim" | "diger";

/** The admin's answer: a short text and up to six listings. `at` changes each time it is sent. */
export type BuildProposal = { text: string; listingIds: string[]; at: string };

/** A listing in a proposal as the customer sees it now (sold ones stay with a label, removed ones drop out). */
export type BuildProposalListing = {
  id: string;
  title: string;
  price: number;
  status: ListingStatus;
  /** For the compatibility check (src/lib/compatibility.ts); older servers send neither. */
  category?: ListingCategory;
  attributes?: Record<string, string | number | boolean>;
};

/** A part chosen in the PC Toplama Sihirbazı, sent with the build request. */
export type BuildPart = { slot: string; name: string };

export type BuildRequest = {
  id: string;
  budget: number;
  usage: BuildUsage;
  apps: string;
  includeMonitor: boolean;
  includePeripherals: boolean;
  note: string;
  name: string;
  phone: string;
  createdAt: string;
  handled: boolean;
  phoneVerified?: boolean;
  proposal?: BuildProposal;
  /** Sent from the PC Toplama Sihirbazı: the chosen parts and the wizard address (query) that reopens them. */
  parts?: BuildPart[];
  wizard?: string;
  /** Server build, customer view only: the proposal's listings as they are now. */
  proposalListings?: BuildProposalListing[];
};

export type Db = {
  version: 1;
  offerSeq: number;
  listings: Listing[];
  offers: Offer[];
  interests: Interest[];
  requests: PartRequest[];
  builds: BuildRequest[];
  /** Keyed by listing id. */
  stats: Record<string, ListingStats>;
};
