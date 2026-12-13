"use client";

import { Columns3, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo } from "react";
import { clearCompare, compareRows, removeFromCompare, toggleCompare, useCompareList } from "@/lib/browser-lists";
import { useDb } from "@/lib/client-store";
import { isPublic } from "@/lib/domain";
import type { Listing } from "@/lib/types";
import { PhotoView } from "../photo";
import { Button, ButtonLink } from "../ui/button";
import { cn } from "../ui/cn";
import { EmptyState, LoadingBlock } from "../ui/states";
import { CategoryPlaceholder } from "./category-tiles";

export const CompareView = () => {
  const db = useDb();
  const ids = useCompareList();
  const listings = useMemo(
    () => (db ? ids.map((id) => db.listings.find((item) => item.id === id)).filter((item): item is Listing => item !== undefined && isPublic(item)) : null),
    [db, ids],
  );
  // Listings that were removed or unpublished drop out quietly.
  useEffect(() => {
    if (!listings) return;
    const gone = ids.filter((id) => !listings.some((listing) => listing.id === id));
    if (gone.length > 0) removeFromCompare(gone);
  }, [ids, listings]);

  if (listings === null) return <LoadingBlock label="Karşılaştırma yükleniyor" />;

  if (listings.length === 0) {
    return (
      <EmptyState icon={Columns3} title="Karşılaştırma listen boş" action={<ButtonLink href="/ilanlar/">İlanlara göz at</ButtonLink>}>
        Karşılaştırmak için ilanlarda Karşılaştır&apos;a bas. En fazla 3 ilanı yan yana görebilirsin.
      </EmptyState>
    );
  }

  const rows = compareRows(listings);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-subtle">
          {listings.length} ilan · Farklı olan satırlar vurgulu.
        </p>
        <Button variant="ghost" size="sm" onClick={() => clearCompare()}>
          Listeyi temizle
        </Button>
      </div>
      <div className="-mx-4 mt-6 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        <table className="w-full min-w-[34rem] table-fixed border-separate border-spacing-0 text-sm">
          <caption className="sr-only">Seçilen ilanların karşılaştırması</caption>
          <colgroup>
            <col className="w-32 sm:w-44" />
            {listings.map((listing) => (
              <col key={listing.id} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <td className="sticky left-0 z-10 bg-canvas" />
              {listings.map((listing) => (
                <th key={listing.id} scope="col" className="px-2 pb-4 text-left align-top font-normal sm:px-3">
                  <div className="relative overflow-hidden rounded-xl border border-line">
                    <PhotoView
                      photo={listing.photos[0]}
                      className="bg-[#0d0d0e]"
                      fallback={<CategoryPlaceholder category={listing.category} className="[&>span]:hidden" />}
                    />
                    <button
                      type="button"
                      onClick={() => toggleCompare(listing.id)}
                      aria-label={`Karşılaştırmadan çıkar: ${listing.title}`}
                      title="Karşılaştırmadan çıkar"
                      className="absolute right-2 top-2 grid size-8 place-items-center rounded-full border border-line bg-canvas/90 text-fg backdrop-blur transition-colors hover:bg-canvas"
                    >
                      <X className="size-4" aria-hidden />
                    </button>
                  </div>
                  <Link href={`/ilan/?id=${listing.id}`} className="mt-3 line-clamp-2 block font-display font-bold leading-snug underline-offset-4 hover:underline">
                    {listing.title}
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} data-differs={row.differs}>
                <th
                  scope="row"
                  className={cn(
                    "sticky left-0 z-10 border-t border-line py-3 pr-3 text-left align-top font-medium text-muted",
                    row.differs ? "bg-surface" : "bg-canvas",
                  )}
                >
                  {row.label}
                </th>
                {row.values.map((value, index) => (
                  <td
                    key={listings[index]?.id ?? index}
                    className={cn("border-t border-line px-2 py-3 align-top sm:px-3", row.differs ? "bg-surface font-semibold text-fg" : "text-muted")}
                  >
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
};
