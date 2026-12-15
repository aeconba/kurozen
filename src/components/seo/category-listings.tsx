"use client";

import { ArrowRight, SearchX } from "lucide-react";
import Link from "next/link";
import { useDb } from "@/lib/client-store";
import { categoryLabel } from "@/lib/labels";
import { usePhone } from "@/lib/use-media";
import type { ListingCategory } from "@/lib/types";
import { ListingCard, ListingCardSkeleton } from "../listings/listing-card";
import { ButtonLink } from "../ui/button";
import { EmptyState } from "../ui/states";

const SHOWN = 12;

/** The listings of one category on its landing page: on sale first, newest first; the full filters live on /ilanlar/. */
export const CategoryListings = ({ category }: { category: ListingCategory }) => {
  const db = useDb();
  const phone = usePhone();
  const label = categoryLabel[category].toLocaleLowerCase("tr");
  const all = `/ilanlar/?kategori=${category}`;
  if (!db) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3" aria-busy="true" aria-label="İlanlar yükleniyor">
        {[0, 1, 2].map((index) => (
          <ListingCardSkeleton key={index} />
        ))}
      </div>
    );
  }
  const onSale = db.listings
    .filter((listing) => listing.category === category && (listing.status === "yayinda" || listing.status === "rezerve"))
    .sort((a, b) => Number(a.status === "rezerve") - Number(b.status === "rezerve") || b.createdAt.localeCompare(a.createdAt));
  if (onSale.length === 0) {
    return (
      <EmptyState
        icon={SearchX}
        title={`Şu an yayında ${label} ilanı yok`}
        action={<ButtonLink href={`/parca-talebi/?kategori=${category}`}>Talep bırak</ButtonLink>}
      >
        Aradığını yaz; eline geçtiğinde sana haber verelim.
      </EmptyState>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3">
        {onSale.slice(0, SHOWN).map((listing) => (
          <ListingCard key={listing.id} listing={listing} compact={phone} />
        ))}
      </div>
      <Link href={all} className="inline-flex items-center gap-1.5 self-start text-sm font-semibold underline-offset-4 hover:underline">
        {onSale.length > SHOWN ? `Tüm ${onSale.length} ${label} ilanını filtrele` : `${categoryLabel[category]} ilanlarını filtrele`}
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </div>
  );
};
