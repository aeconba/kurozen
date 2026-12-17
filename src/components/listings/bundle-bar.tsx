"use client";

import { PackageOpen, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { clearBundle, useBundleList, useCompareList } from "@/lib/browser-lists";
import { useDb } from "@/lib/client-store";
import { isPublic } from "@/lib/domain";
import { formatPrice } from "@/lib/labels";
import type { Listing } from "@/lib/types";
import { cn } from "../ui/cn";

/**
 * Fixed bar while listings wait on the "Birlikte al" list. Not on the list's own page. When the comparison bar is
 * up too, this one sits just above it.
 */
export const BundleBar = () => {
  const ids = useBundleList();
  const compareIds = useCompareList();
  const db = useDb();
  const pathname = usePathname();
  const listings = useMemo(
    () => (db ? ids.map((id) => db.listings.find((item) => item.id === id)).filter((item): item is Listing => item !== undefined && isPublic(item)) : []),
    [db, ids],
  );
  const compareUp = useMemo(
    () => !pathname.startsWith("/karsilastir") && db !== null && compareIds.some((id) => db.listings.some((item) => item.id === id && isPublic(item))),
    [compareIds, db, pathname],
  );
  if (listings.length === 0 || pathname.startsWith("/birlikte-al")) return null;
  const onListing = pathname.startsWith("/ilan/");
  const total = listings.reduce((sum, listing) => sum + listing.price, 0);
  const ready = listings.length >= 2;
  return (
    <section
      aria-label="Birlikte al listesi"
      className={cn(
        "fixed inset-x-3 z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line-strong bg-canvas p-2.5 shadow-xl sm:inset-x-auto sm:left-1/2 sm:w-[28rem] sm:-translate-x-1/2",
        onListing
          ? compareUp
            ? "bottom-[calc(9.75rem+env(safe-area-inset-bottom))] lg:bottom-[5.25rem]"
            : "bottom-[calc(5.5rem+env(safe-area-inset-bottom))] lg:bottom-4"
          : compareUp
            ? "bottom-[calc(max(1rem,env(safe-area-inset-bottom))+4.25rem)]"
            : "bottom-[max(1rem,env(safe-area-inset-bottom))]",
      )}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-raised text-fg">
        <PackageOpen className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="text-sm font-semibold">
          Birlikte al · {listings.length} ilan
        </p>
        <p className="truncate text-xs text-muted">
          {ready ? `Ayrı ayrı toplam ${formatPrice(total)}` : "Bir ilan daha ekle, paket fiyatı iste"}
        </p>
      </div>
      <Link
        href="/birlikte-al/"
        className="flex h-10 shrink-0 items-center justify-center rounded-xl bg-inverse px-4 text-sm font-semibold text-inverse-fg transition-opacity hover:opacity-90"
      >
        Listeyi gör
      </Link>
      <button
        type="button"
        onClick={() => clearBundle()}
        aria-label="Birlikte al listesini temizle"
        title="Temizle"
        className="grid size-10 shrink-0 place-items-center rounded-xl text-muted transition-colors hover:bg-raised hover:text-fg"
      >
        <X className="size-4" aria-hidden />
      </button>
    </section>
  );
};
