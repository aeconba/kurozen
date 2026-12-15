import { localDate } from "./aftersale";
import type { Listing, Offer } from "./types";

/**
 * The "Raporlar" page's numbers, from the shop's own records only: sales, what each device cost (admin/costs),
 * listings on sale and accepted offers. Profit is gross (sale price − purchase − extra costs) and only for sales
 * whose purchase cost was entered; nothing is estimated. Months and days are Istanbul time.
 */
export type ListingCost = { listingId: string; purchaseCost: number | null; extraCost: number; note: string; updatedAt: string };
export type ReportListing = Pick<Listing, "id" | "title" | "category" | "price" | "status" | "createdAt" | "isSample">;
export type ReportSale = { listingId: string; listingTitle: string; price: number; deliveredAt: string };
export type ReportOffer = Pick<Offer, "status" | "quotedPrice" | "updatedAt" | "isSample">;

export type MonthSummary = { month: string; sold: number; revenue: number; profit: number; profitSales: number; bought: number; paid: number };
export type StockItem = { listingId: string; title: string; price: number; days: number; cost: number | null };
export type BusinessReport = {
  months: MonthSummary[];
  stock: StockItem[];
  stockValue: { count: number; price: number; cost: number; costed: number };
  speed: { medianDays: number | null; byCategory: Array<{ category: Listing["category"]; count: number; medianDays: number }> };
};

const MONTHS = 12;
const DAY = 86_400_000;

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY;
const daysBetween = (from: string, to: string) => Math.round(dayNumber(to) - dayNumber(from));

const median = (values: number[]) => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? (sorted[middle] ?? 0) : Math.round(((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2);
};

/** The last twelve months as YYYY-MM, newest first. */
const lastMonths = (today: string) => {
  const [year = 0, month = 1] = today.split("-").map(Number);
  return Array.from({ length: MONTHS }, (_, back) => {
    const index = year * 12 + (month - 1) - back;
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
  });
};

export const businessReport = ({
  listings,
  sales,
  costs,
  offers,
  now,
}: {
  listings: ReportListing[];
  sales: ReportSale[];
  costs: ListingCost[];
  offers: ReportOffer[];
  now: Date;
}): BusinessReport => {
  const today = localDate(now);
  const costOf = new Map(costs.map((item) => [item.listingId, item]));
  const listingOf = new Map(listings.map((item) => [item.id, item]));
  const totalCost = (listingId: string) => {
    const item = costOf.get(listingId);
    return item && item.purchaseCost !== null ? item.purchaseCost + item.extraCost : null;
  };

  const months = new Map<string, MonthSummary>(
    lastMonths(today).map((month) => [month, { month, sold: 0, revenue: 0, profit: 0, profitSales: 0, bought: 0, paid: 0 }]),
  );
  for (const sale of sales) {
    const summary = months.get(sale.deliveredAt.slice(0, 7));
    if (!summary) continue;
    summary.sold += 1;
    summary.revenue += sale.price;
    const spent = totalCost(sale.listingId);
    if (spent !== null) {
      summary.profit += sale.price - spent;
      summary.profitSales += 1;
    }
  }
  for (const offer of offers) {
    if (offer.status !== "kabul-edildi" || offer.isSample || !offer.quotedPrice || offer.quotedPrice <= 0) continue;
    const summary = months.get(localDate(new Date(offer.updatedAt)).slice(0, 7));
    if (!summary) continue;
    summary.bought += 1;
    summary.paid += offer.quotedPrice;
  }

  const stock = listings
    .filter((item) => !item.isSample && (item.status === "yayinda" || item.status === "rezerve"))
    .map((item) => ({
      listingId: item.id,
      title: item.title,
      price: item.price,
      days: Math.max(0, daysBetween(localDate(new Date(item.createdAt)), today)),
      cost: totalCost(item.id),
    }))
    .sort((a, b) => b.days - a.days);
  const costed = stock.filter((item) => item.cost !== null);

  const yearAgo = dayNumber(today) - 365;
  const soldIn: Array<{ category: Listing["category"]; days: number }> = [];
  for (const sale of sales) {
    const item = listingOf.get(sale.listingId);
    if (!item || dayNumber(sale.deliveredAt) < yearAgo) continue;
    const days = daysBetween(localDate(new Date(item.createdAt)), sale.deliveredAt);
    if (days >= 0) soldIn.push({ category: item.category, days });
  }
  const categories = [...new Set(soldIn.map((item) => item.category))].map((category) => {
    const days = soldIn.filter((item) => item.category === category).map((item) => item.days);
    return { category, count: days.length, medianDays: median(days) ?? 0 };
  });

  return {
    months: [...months.values()],
    stock,
    stockValue: { count: stock.length, price: stock.reduce((sum, item) => sum + item.price, 0), cost: costed.reduce((sum, item) => sum + (item.cost ?? 0), 0), costed: costed.length },
    speed: { medianDays: median(soldIn.map((item) => item.days)), byCategory: categories.sort((a, b) => b.count - a.count || a.medianDays - b.medianDays) },
  };
};

/**
 * A whole lira amount as typed: "8.000", "8000 ₺", "0". Empty is null (unknown). A dot that is not a thousands
 * separator ("8.5") or a comma is NaN, so a typo is refused instead of saved as 85.
 */
export const parseAmount = (text: string): number | null => {
  const cleaned = text.replace(/[₺\s]/g, "");
  if (cleaned === "") return null;
  return /^\d{1,3}(\.\d{3})+$|^\d+$/.test(cleaned) ? Number(cleaned.replace(/\./g, "")) : Number.NaN;
};

/** "3/20 satıştan" when a profit rests on only some of the sales; null when on all of them or none. */
export const profitCoverage = (profitSales: number, sold: number) => (profitSales > 0 && profitSales < sold ? `${profitSales}/${sold} satıştan` : null);
