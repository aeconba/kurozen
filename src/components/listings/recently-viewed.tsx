"use client";

import { useMemo } from "react";
import { useRecentlyViewed } from "@/lib/browser-lists";
import { useDb } from "@/lib/client-store";
import { isPublic } from "@/lib/domain";
import type { Listing } from "@/lib/types";
import { ListingCard } from "./listing-card";

/** Listings this browser looked at last, newest first. Nothing is drawn while the list is empty. */
export const RecentlyViewed = ({ excludeId, className }: { excludeId?: string; className?: string }) => {
  const ids = useRecentlyViewed();
  const db = useDb();
  const listings = useMemo(
    () =>
      db
        ? ids
            .filter((id) => id !== excludeId)
            .map((id) => db.listings.find((item) => item.id === id))
            .filter((item): item is Listing => item !== undefined && isPublic(item))
        : [],
    [db, ids, excludeId],
  );
  if (listings.length === 0) return null;
  return (
    <section aria-labelledby="son-bakilanlar" className={className}>
      <h2 id="son-bakilanlar" className="font-display text-xl font-bold tracking-tight">
        Son baktıkların
      </h2>
      <ul className="-mx-4 mt-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:thin] sm:mx-0 sm:gap-4 sm:px-0">
        {listings.map((listing) => (
          <li key={listing.id} className="w-44 shrink-0 snap-start sm:w-56">
            <ListingCard listing={listing} compact />
          </li>
        ))}
      </ul>
    </section>
  );
};
