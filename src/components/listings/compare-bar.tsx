"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { clearCompare, useCompareList } from "@/lib/browser-lists";
import { useDb } from "@/lib/client-store";
import { isPublic } from "@/lib/domain";
import type { Listing } from "@/lib/types";
import { PhotoView } from "../photo";
import { cn } from "../ui/cn";
import { CategoryIcon } from "./category-tiles";

/** Fixed bar while 1–3 listings wait to be compared. Not on the comparison page itself. */
export const CompareBar = () => {
  const ids = useCompareList();
  const db = useDb();
  const pathname = usePathname();
  const listings = useMemo(
    () => (db ? ids.map((id) => db.listings.find((item) => item.id === id)).filter((item): item is Listing => item !== undefined && isPublic(item)) : []),
    [db, ids],
  );
  if (listings.length === 0 || pathname.startsWith("/karsilastir")) return null;
  // The listing page has its own sticky bar on phones; sit above it.
  const onListing = pathname.startsWith("/ilan/");
  return (
    <section
      aria-label="Karşılaştırma listesi"
      className={cn(
        "fixed inset-x-3 z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line-strong bg-canvas p-2.5 shadow-xl sm:inset-x-auto sm:left-1/2 sm:w-[28rem] sm:-translate-x-1/2",
        onListing ? "bottom-[calc(5.5rem+env(safe-area-inset-bottom))] lg:bottom-4" : "bottom-[max(1rem,env(safe-area-inset-bottom))]",
      )}
    >
      <ul className="flex shrink-0 -space-x-2" aria-label="Seçilen ilanlar">
        {listings.map((listing) => (
          <li key={listing.id} title={listing.title} className="size-10 overflow-hidden rounded-lg border-2 border-canvas bg-[#0d0d0e]">
            <PhotoView
              photo={listing.photos[0]}
              sizes="size-full"
              className="bg-[#0d0d0e]"
              alt={listing.title}
              fallback={
                <span className="grid size-full place-items-center text-white/70">
                  <CategoryIcon category={listing.category} className="size-4" />
                  <span className="sr-only">{listing.title}</span>
                </span>
              }
            />
          </li>
        ))}
      </ul>
      <Link
        href="/karsilastir/"
        className="flex h-10 flex-1 items-center justify-center rounded-xl bg-inverse px-4 text-sm font-semibold text-inverse-fg transition-opacity hover:opacity-90"
      >
        Karşılaştır ({listings.length})
      </Link>
      <button
        type="button"
        onClick={() => clearCompare()}
        aria-label="Karşılaştırma listesini temizle"
        title="Temizle"
        className="grid size-10 shrink-0 place-items-center rounded-xl text-muted transition-colors hover:bg-raised hover:text-fg"
      >
        <X className="size-4" aria-hidden />
      </button>
    </section>
  );
};
