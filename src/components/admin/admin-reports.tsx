"use client";

import { ServerOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Sale } from "@/lib/aftersale";
import { apiGet, errorText, serverMode } from "@/lib/api";
import { businessReport, profitCoverage, type ListingCost, type MonthSummary } from "@/lib/business";
import { useDb } from "@/lib/client-store";
import { categoryLabel } from "@/lib/labels";
import { Badge } from "../ui/badge";
import { cn } from "../ui/cn";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { AdminPageHeader } from "./admin-shell";
import { Panel } from "./admin-ui";

const number = new Intl.NumberFormat("tr-TR");
const tl = (value: number) => `${number.format(value)} ₺`;
const monthDate = (month: string) => new Date(`${month}-01T12:00:00Z`);
const monthLong = (month: string) => new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" }).format(monthDate(month));
const monthShort = (month: string) => new Intl.DateTimeFormat("tr-TR", { month: "short", timeZone: "UTC" }).format(monthDate(month));

const Tile = ({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "danger" }) => (
  <div className="flex flex-col gap-1 rounded-xl border border-line p-4">
    <p className="text-xs font-semibold text-muted">{label}</p>
    <p className={cn("font-display text-2xl font-bold tabular-nums", tone === "danger" && "text-danger")}>{value}</p>
    {note && <p className="text-xs text-subtle">{note}</p>}
  </div>
);

const profitNote = (month: MonthSummary) =>
  month.sold === 0
    ? "Satış yok"
    : month.profitSales === 0
      ? "Maliyeti girilmiş satış yok"
      : month.profitSales === month.sold
        ? `${month.sold} satıştan`
        : `${month.sold} satıştan maliyeti girilen ${month.profitSales} tanesi`;

/** One series (revenue per month), oldest on the left. Each column is a focus stop with its own tooltip. */
const RevenueChart = ({ months }: { months: MonthSummary[] }) => {
  const ordered = [...months].reverse();
  const max = Math.max(...ordered.map((month) => month.revenue), 0);
  if (max === 0) return <p className="px-5 py-8 text-center text-sm text-muted">Son 12 ayda kayıtlı satış yok.</p>;
  return (
    <div className="px-5 pb-4 pt-6">
      <p className="text-xs tabular-nums text-subtle">{tl(max)}</p>
      <div className="relative mt-1 flex h-40 items-end gap-1 border-b border-line-strong sm:gap-2">
        <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-line" aria-hidden />
        {ordered.map((month) => (
          <div
            key={month.month}
            tabIndex={0}
            aria-label={`${monthLong(month.month)}: ${tl(month.revenue)} ciro, ${month.sold} satış`}
            className="group relative flex h-full flex-1 items-end justify-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-fg"
          >
            {month.revenue > 0 && <div className="w-3/5 max-w-8 rounded-t bg-fg" style={{ height: `${Math.max(2, (month.revenue / max) * 100)}%` }} />}
            <div
              role="tooltip"
              className="pointer-events-none absolute bottom-full z-10 mb-2 hidden w-max max-w-44 rounded-lg border border-line bg-canvas px-3 py-2 text-xs shadow-lg group-hover:block group-focus-visible:block"
            >
              <p className="font-semibold">{monthLong(month.month)}</p>
              <p className="tabular-nums">{tl(month.revenue)} ciro</p>
              <p className="tabular-nums text-muted">{month.sold} satış</p>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1 sm:gap-2" aria-hidden>
        {ordered.map((month) => (
          <span key={month.month} className="flex-1 text-center text-[11px] text-subtle">
            {monthShort(month.month)}
          </span>
        ))}
      </div>
    </div>
  );
};

const th = "px-4 py-2.5 text-left text-xs font-semibold text-muted";
const td = "px-4 py-2.5 tabular-nums";

/**
 * Yönetim → Raporlar (live site only): sales, gross profit, purchases, stock waiting time and selling speed, from
 * the shop's own records. Gross profit only where the purchase cost was entered (Maliyet panel of a listing).
 */
export const AdminReports = () => {
  const db = useDb();
  const [sales, setSales] = useState<Sale[]>();
  const [costs, setCosts] = useState<ListingCost[]>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!serverMode) return;
    Promise.all([apiGet<{ sales: Sale[] }>("admin/sales"), apiGet<{ costs: ListingCost[] }>("admin/costs")])
      .then(([found, stored]) => {
        setSales(found.sales);
        setCosts(stored.costs);
      })
      .catch((reason) => setError(errorText(reason)));
  }, []);

  const report = useMemo(
    () => (db && sales && costs ? businessReport({ listings: db.listings, sales, costs, offers: db.offers, now: new Date() }) : null),
    [db, sales, costs],
  );

  if (!serverMode) {
    return (
      <>
        <AdminPageHeader title="Raporlar" />
        <EmptyState icon={ServerOff} title="Bu sayfa sunucu gerektirir">
          Raporlar kurozen.tr üzerindeki satış ve maliyet kayıtlarından hesaplanır.
        </EmptyState>
      </>
    );
  }
  if (error) {
    return (
      <>
        <AdminPageHeader title="Raporlar" />
        <Notice tone="danger" title="Raporlar yüklenemedi">
          {error}
        </Notice>
      </>
    );
  }
  if (!report) return <LoadingBlock label="Raporlar hazırlanıyor" />;

  const [current] = report.months;
  const totals = report.months.reduce(
    (sum, month) => ({ sold: sum.sold + month.sold, revenue: sum.revenue + month.revenue, profit: sum.profit + month.profit, profitSales: sum.profitSales + month.profitSales, bought: sum.bought + month.bought, paid: sum.paid + month.paid }),
    { sold: 0, revenue: 0, profit: 0, profitSales: 0, bought: 0, paid: 0 },
  );

  return (
    <>
      <AdminPageHeader title="Raporlar" description="Satış kayıtları, girilen maliyetler, kabul edilen teklifler ve yayındaki ilanlardan. Tahmin yok." />
      <div className="flex flex-col gap-6">
        {current && (
          <section aria-labelledby="rapor-bu-ay" className="flex flex-col gap-3">
            <h2 id="rapor-bu-ay" className="font-display text-lg font-bold">
              Bu ay
            </h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <Tile label="Satış" value={number.format(current.sold)} note={monthLong(current.month)} />
              <Tile label="Ciro" value={tl(current.revenue)} />
              <Tile label="Brüt kâr" value={current.profitSales ? tl(current.profit) : "—"} note={profitNote(current)} tone={current.profit < 0 ? "danger" : undefined} />
              <Tile label="Alım" value={tl(current.paid)} note={`${current.bought} kabul edilen teklif`} />
              <Tile label="Ortanca satış süresi" value={report.speed.medianDays === null ? "—" : `${report.speed.medianDays} gün`} note="Son 12 ay" />
            </div>
          </section>
        )}

        <Panel title="Aylık ciro">
          <RevenueChart months={report.months} />
        </Panel>

        <section aria-labelledby="rapor-aylik" className="rounded-xl border border-line bg-canvas">
          <h2 id="rapor-aylik" className="border-b border-line px-5 py-3.5 font-display text-sm font-bold">
            Aylık özet
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="border-b border-line">
                <tr>
                  <th scope="col" className={th}>Ay</th>
                  <th scope="col" className={cn(th, "text-right")}>Satış</th>
                  <th scope="col" className={cn(th, "text-right")}>Ciro</th>
                  <th scope="col" className={cn(th, "text-right")}>Brüt kâr</th>
                  <th scope="col" className={cn(th, "text-right")}>Alım</th>
                  <th scope="col" className={cn(th, "text-right")}>Ödenen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {report.months.map((month) => (
                  <tr key={month.month}>
                    <th scope="row" className="px-4 py-2.5 text-left font-medium">{monthLong(month.month)}</th>
                    <td className={cn(td, "text-right")}>{month.sold}</td>
                    <td className={cn(td, "text-right")}>{tl(month.revenue)}</td>
                    <td className={cn(td, "text-right", month.profit < 0 && "text-danger")}>
                      {month.profitSales ? tl(month.profit) : "—"}
                      {profitCoverage(month.profitSales, month.sold) && <span className="ml-1 text-xs text-subtle">({profitCoverage(month.profitSales, month.sold)})</span>}
                    </td>
                    <td className={cn(td, "text-right")}>{month.bought}</td>
                    <td className={cn(td, "text-right")}>{tl(month.paid)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-line-strong font-semibold">
                <tr>
                  <th scope="row" className="px-4 py-2.5 text-left">12 ay</th>
                  <td className={cn(td, "text-right")}>{totals.sold}</td>
                  <td className={cn(td, "text-right")}>{tl(totals.revenue)}</td>
                  <td className={cn(td, "text-right")}>
                    {totals.profitSales ? tl(totals.profit) : "—"}
                    {profitCoverage(totals.profitSales, totals.sold) && <span className="ml-1 text-xs font-normal text-subtle">({profitCoverage(totals.profitSales, totals.sold)})</span>}
                  </td>
                  <td className={cn(td, "text-right")}>{totals.bought}</td>
                  <td className={cn(td, "text-right")}>{tl(totals.paid)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
          <section aria-labelledby="rapor-stok" className="rounded-xl border border-line bg-canvas">
            <div className="border-b border-line px-5 py-3.5">
              <h2 id="rapor-stok" className="font-display text-sm font-bold">
                Stokta bekleyenler
              </h2>
              <p className="mt-1 text-xs text-muted">
                {report.stockValue.count} ilan · ilan fiyatıyla {tl(report.stockValue.price)}
                {report.stockValue.costed > 0 && ` · maliyeti girilen ${report.stockValue.costed} ilanın maliyeti ${tl(report.stockValue.cost)}`}
              </p>
            </div>
            {report.stock.length === 0 ? (
              <p className="px-5 py-6 text-sm text-muted">Satışta ilan yok.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] text-sm">
                  <thead className="border-b border-line">
                    <tr>
                      <th scope="col" className={th}>İlan</th>
                      <th scope="col" className={cn(th, "text-right")}>Bekliyor</th>
                      <th scope="col" className={cn(th, "text-right")}>Fiyat</th>
                      <th scope="col" className={cn(th, "text-right")}>Maliyet</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {report.stock.map((item) => (
                      <tr key={item.listingId}>
                        <td className="max-w-64 truncate px-4 py-2.5">
                          <Link href={`/yonetim/ilan/?id=${encodeURIComponent(item.listingId)}`} className="hover:underline">
                            {item.title}
                          </Link>
                        </td>
                        <td className={cn(td, "text-right")}>
                          {item.days >= 60 ? <Badge tone="warn">{item.days} gün</Badge> : `${item.days} gün`}
                        </td>
                        <td className={cn(td, "text-right")}>{tl(item.price)}</td>
                        <td className={cn(td, "text-right text-muted")}>{item.cost === null ? "—" : tl(item.cost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-labelledby="rapor-hiz" className="rounded-xl border border-line bg-canvas">
            <div className="border-b border-line px-5 py-3.5">
              <h2 id="rapor-hiz" className="font-display text-sm font-bold">
                Satış hızı
              </h2>
              <p className="mt-1 text-xs text-muted">Son 12 ay, ilanın açıldığı günden teslim gününe (ortanca).</p>
            </div>
            {report.speed.byCategory.length === 0 ? (
              <p className="px-5 py-6 text-sm text-muted">Hesaplanacak satış yok.</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="border-b border-line">
                  <tr>
                    <th scope="col" className={th}>Kategori</th>
                    <th scope="col" className={cn(th, "text-right")}>Satış</th>
                    <th scope="col" className={cn(th, "text-right")}>Süre</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {report.speed.byCategory.map((row) => (
                    <tr key={row.category}>
                      <th scope="row" className="px-4 py-2.5 text-left font-medium">{categoryLabel[row.category]}</th>
                      <td className={cn(td, "text-right")}>{row.count}</td>
                      <td className={cn(td, "text-right")}>{row.medianDays} gün</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>

        <p className="text-xs leading-relaxed text-subtle">
          Brüt kâr = satış fiyatı − alış maliyeti − ek masraf; yalnızca alış maliyeti girilmiş satışlar sayılır. Kira, vergi,
          kargo gibi giderler dahil değildir. Alım, kabul edilen tekliflerin son güncellendiği aya yazılır. Stok süresi ilanın
          açıldığı günden sayılır.
        </p>
      </div>
    </>
  );
};
