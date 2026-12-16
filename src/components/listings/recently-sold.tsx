"use client";

import { BadgeCheck } from "lucide-react";
import { recentlySold } from "@/lib/budget";
import { useDb } from "@/lib/client-store";
import { usePhone } from "@/lib/use-media";
import { ButtonLink } from "../ui/button";
import { EmptyState } from "../ui/states";
import { ListingCard, ListingCardSkeleton } from "./listing-card";

const SHOWN = 24;

const soldDate = (iso: string) => new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });

/** Son Satılanlar: the shop's real sales, newest first, with the day each one sold. */
export const RecentlySold = () => {
  const db = useDb();
  const phone = usePhone();
  if (!db) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3" aria-busy="true" aria-label="İlanlar yükleniyor">
        {[0, 1, 2].map((index) => (
          <ListingCardSkeleton key={index} />
        ))}
      </div>
    );
  }
  const sold = recentlySold(db.listings, SHOWN);
  if (sold.length === 0) {
    return (
      <EmptyState icon={BadgeCheck} title="Henüz satış kaydı yok" action={<ButtonLink href="/ilanlar/">İlanlara Göz At</ButtonLink>}>
        Satılan ürünler burada, satıldıkları günle birlikte listelenir.
      </EmptyState>
    );
  }
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3">
      {sold.map((listing) => (
        <li key={listing.id} className="flex flex-col gap-2">
          <ListingCard listing={listing} compact={phone} showcase />
          <p className="text-xs text-muted">
            <time dateTime={listing.soldAt ?? listing.updatedAt}>{soldDate(listing.soldAt ?? listing.updatedAt)}</time> tarihinde satıldı
          </p>
        </li>
      ))}
    </ul>
  );
};
