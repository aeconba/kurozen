"use client";

import { ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { stockByCategory, type CategoryStock } from "@/lib/admin";
import { useDb } from "@/lib/client-store";
import { categoryLabel, formatPrice } from "@/lib/labels";
import { CategoryChip } from "../listings/category-tiles";
import { ButtonLink } from "../ui/button";
import { cn } from "../ui/cn";
import { LoadingBlock } from "../ui/states";
import { AdminPageHeader } from "./admin-shell";
import { FilterTabs, Panel } from "./admin-ui";

type View = "elde" | "tumu";

const Figure = ({ label, value, detail }: { label: string; value: string | number; detail?: string }) => (
  <div className="rounded-xl border border-line bg-canvas p-4 sm:p-5">
    <p className="text-sm font-medium text-muted">{label}</p>
    <p className="mt-3 font-display text-[1.75rem] font-bold leading-none tabular-nums sm:text-[2rem]">{value}</p>
    {detail && <p className="mt-2 text-xs text-subtle">{detail}</p>}
  </div>
);

const Split = ({ live, drafts }: { live: number; drafts: number }) => (
  <span className="flex items-center gap-3 text-xs text-muted">
    {live > 0 && (
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="size-2 rounded-full bg-ok" />
        {live} yayında
      </span>
    )}
    {drafts > 0 && (
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="size-2 rounded-full bg-line-strong" />
        {drafts} taslak
      </span>
    )}
  </span>
);

const CategoryRow = ({ row, max }: { row: CategoryStock; max: number }) => {
  const empty = row.inHand === 0;
  return (
    <li>
      <details className="group/row" open={false}>
        <summary
          className={cn(
            "grid cursor-pointer list-none grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 transition-colors hover:bg-surface sm:grid-cols-[72px_minmax(0,1fr)_120px_140px_20px] sm:px-5 [&::-webkit-details-marker]:hidden",
            empty && "opacity-60",
          )}
        >
          <CategoryChip category={row.category} className="aspect-[4/3] w-14 sm:w-[72px]" />
          <span className="min-w-0">
            <span className="block font-semibold">{categoryLabel[row.category]}</span>
            {empty ? (
              <span className="mt-0.5 block text-xs text-subtle">
                Elde yok{row.sold > 0 ? ` · ${row.sold} satıldı` : ""}
              </span>
            ) : (
              <span className="mt-1 block">
                <Split live={row.live} drafts={row.drafts} />
              </span>
            )}
            <span aria-hidden className="mt-2 hidden h-1.5 overflow-hidden rounded-full bg-raised sm:block">
              <span className="block h-full rounded-full bg-fg" style={{ width: `${max ? (row.inHand / max) * 100 : 0}%` }} />
            </span>
          </span>
          <span className="text-right sm:text-left">
            <span className="block font-display text-2xl font-bold leading-none tabular-nums">{row.inHand}</span>
            <span className="text-xs text-subtle">adet elde</span>
          </span>
          <span className="col-start-2 text-sm tabular-nums text-muted sm:col-start-auto sm:text-right">
            {row.value > 0 ? formatPrice(row.value) : "—"}
          </span>
          <ChevronRight
            className="hidden size-4 text-subtle transition-transform group-open/row:rotate-90 sm:block"
            aria-hidden
          />
        </summary>

        <div className="border-t border-line bg-surface px-4 py-3 sm:px-5 sm:pl-[108px]">
          {row.items.length === 0 ? (
            <p className="text-sm text-muted">Bu kategoride elde parça yok.</p>
          ) : (
            <ul className="divide-y divide-line">
              {row.items.map((item) => (
                <li key={item.title} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                  <Link
                    href={
                      item.listingIds.length === 1
                        ? `/yonetim/ilan/?id=${item.listingIds[0]}`
                        : `/yonetim/ilanlar/?kategori=${row.category}&q=${encodeURIComponent(item.title)}`
                    }
                    className="min-w-0 basis-full text-sm font-medium hover:underline sm:basis-0 sm:flex-1 sm:truncate"
                  >
                    {item.title}
                  </Link>
                  <Split live={item.live} drafts={item.drafts} />
                  <span className="ml-auto w-16 text-right text-sm font-semibold tabular-nums sm:ml-0">{item.count} adet</span>
                  <span className="w-24 text-right text-sm tabular-nums text-muted">{formatPrice(item.value)}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <Link href={`/yonetim/ilanlar/?kategori=${row.category}`} className="font-semibold hover:underline">
              {categoryLabel[row.category]} ilanlarını aç
            </Link>
            {row.removed > 0 && <span className="text-subtle">{row.removed} ilan yayından kaldırılmış (sayılmadı)</span>}
          </div>
        </div>
      </details>
    </li>
  );
};

export const AdminStock = () => {
  const db = useDb();
  const [view, setView] = useState<View>("elde");
  const stock = useMemo(() => (db ? stockByCategory(db) : null), [db]);
  if (!stock) return <LoadingBlock />;

  const total = stock.reduce((sum, row) => sum + row.inHand, 0);
  const value = stock.reduce((sum, row) => sum + row.value, 0);
  const live = stock.reduce((sum, row) => sum + row.live, 0);
  const drafts = stock.reduce((sum, row) => sum + row.drafts, 0);
  const sold = stock.reduce((sum, row) => sum + row.sold, 0);
  const withStock = stock.filter((row) => row.inHand > 0);
  const rows = view === "elde" ? [...withStock].sort((a, b) => b.inHand - a.inHand || b.value - a.value) : stock;
  const max = Math.max(0, ...stock.map((row) => row.inHand));

  return (
    <>
      <AdminPageHeader
        title="Stok"
        description="Hangi parçadan elinde kaç adet olduğu. İlanlardan hesaplanır: yayındaki ve taslaktaki her ilan bir adettir; satılan ve yayından kaldırılanlar sayılmaz."
        actions={
          <ButtonLink href="/yonetim/ilan/" variant="secondary">
            <Plus className="size-4" aria-hidden />
            Stoğa ekle
          </ButtonLink>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Figure label="Elde parça" value={total} detail={`${live} yayında · ${drafts} taslak`} />
        <Figure label="Elde toplam değer" value={formatPrice(value)} detail="İlan fiyatlarının toplamı" />
        <Figure label="Stoğu olan kategori" value={`${withStock.length} / ${stock.length}`} />
        <Figure label="Satılan" value={sold} detail="Satıldı olarak işaretlenen ilanlar" />
      </div>

      <div className="mt-6">
        <FilterTabs
          label="Görünüm"
          value={view}
          onChange={setView}
          options={[
            { value: "elde" as const, label: "Elde olanlar", count: withStock.length },
            { value: "tumu" as const, label: "Tüm kategoriler", count: stock.length },
          ]}
        />
      </div>

      <Panel className="mt-4">
        <div className="hidden grid-cols-[72px_minmax(0,1fr)_120px_140px_20px] gap-x-4 border-b border-line px-5 py-2.5 text-xs font-medium text-subtle sm:grid">
          <span />
          <span>Kategori</span>
          <span>Elde</span>
          <span className="text-right">Değer</span>
          <span />
        </div>
        {rows.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="font-semibold">Elde parça yok</p>
            <p className="mt-1 text-sm text-muted">Yeni ilan oluşturduğunda (taslak da olsa) burada sayılır.</p>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((row) => (
              <CategoryRow key={row.category} row={row} max={max} />
            ))}
          </ul>
        )}
      </Panel>
      <p className="mt-3 text-xs text-subtle">Satıra tıklayınca o kategorideki parçalar model model açılır.</p>
    </>
  );
};
