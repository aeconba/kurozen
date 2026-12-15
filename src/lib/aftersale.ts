import type { Photo } from "./types";

/** After the sale: what the server keeps about a purchase, a warranty claim and a buyer review. */

export type IssueStatus = "alindi" | "inceleniyor" | "onarim" | "degisim" | "geri-alim" | "kapsam-disi" | "cozuldu";

export const issueStatusLabel: Record<IssueStatus, string> = {
  alindi: "Alındı",
  inceleniyor: "İnceleniyor",
  onarim: "Onarımda",
  degisim: "Değişim yapılacak",
  "geri-alim": "Geri alım yapılacak",
  "kapsam-disi": "Garanti kapsamı dışında",
  cozuldu: "Çözüldü",
};

export const issueStatuses = Object.keys(issueStatusLabel) as IssueStatus[];

export const issueOpen = (status: IssueStatus) => status !== "cozuldu" && status !== "kapsam-disi";

export type SaleChecklist = { shown: boolean; reportReviewed: boolean; warrantyExplained: boolean };

export const saleChecklistLabel: Record<keyof SaleChecklist, string> = {
  shown: "Ürün alıcıya çalışırken gösterildi",
  reportReviewed: "Kontrol raporu birlikte incelendi",
  warrantyExplained: "Garanti koşulları anlatıldı",
};

export type Issue = {
  id: string;
  status: IssueStatus;
  text: string;
  photos: Photo[];
  reply: string;
  createdAt: string;
  updatedAt: string;
};

export type ReviewStatus = "bekliyor" | "yayinda" | "gizli";

export type CustomerReview = { id: string; rating: number; text: string; status: ReviewStatus; createdAt: string };

export type Purchase = {
  id: string;
  number: string;
  listingId: string;
  listingTitle: string;
  price: number;
  deliveredAt: string;
  warrantyDays: number;
  warrantyUntil: string | null;
  checklist: SaleChecklist;
  accessories: string;
  confirmedAt: string | null;
  issues: Issue[];
  review: CustomerReview | null;
};

export type Sale = Omit<Purchase, "issues" | "review"> & {
  name: string;
  phone: string;
  email: string;
  note: string;
  followupAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** The buyer's address belongs to an account, so they see the sale in Hesabım. */
  customer: boolean;
  /** When the thank-you mail (with the review call) went to the buyer's address. */
  thanksAt?: string | null;
  /** An account whose number is the buyer's phone, while the sale joined no account. Linked only by the admin. */
  suggestion?: { name: string; email: string };
};

export type PublicReview = { id: string; name: string; title: string; listingId: string; rating: number; text: string; at: string };

/** Today in Antalya as YYYY-MM-DD. */
export const localDate = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(now);

/** Days left until the warranty's last day (0 on the last day), or null when there is none or it has ended. */
export const warrantyLeft = (until: string | null, now = new Date()) => {
  if (!until) return null;
  const days = Math.round((Date.parse(`${until}T00:00:00Z`) - Date.parse(`${localDate(now)}T00:00:00Z`)) / 86_400_000);
  return days < 0 ? null : days;
};
