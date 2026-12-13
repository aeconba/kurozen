"use client";

import { Heart, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { clearFavorites, useDb, useFavorites } from "@/lib/client-store";
import { readFavoritePrices } from "@/lib/browser-lists";
import { isPublic } from "@/lib/domain";
import { formatPrice } from "@/lib/labels";
import type { Listing } from "@/lib/types";
import { Button, ButtonLink } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { EmptyState } from "../ui/states";
import { useToast } from "../ui/toast";
import { usePhone } from "@/lib/use-media";
import { ListingCard, ListingCardSkeleton } from "./listing-card";

export const FavoritesView = () => {
  const db = useDb();
  const phone = usePhone();
  const favorites = useFavorites();
  const toast = useToast();
  const [confirmClear, setConfirmClear] = useState(false);

  const { listings, missing } = useMemo(() => {
    if (!db || !favorites) return { listings: null, missing: 0 };
    const found = favorites
      .map((id) => db.listings.find((listing) => listing.id === id))
      .filter((listing): listing is Listing => listing !== undefined && isPublic(listing));
    return { listings: found, missing: favorites.length - found.length };
  }, [db, favorites]);
  // The price each one had when it was added (this browser only).
  const savedPrices = useMemo(() => (favorites ? readFavoritePrices() : {}), [favorites]);

  if (listings === null) {
    return (
      <div role="status" className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3">
        <span className="sr-only">Favoriler yükleniyor…</span>
        {Array.from({ length: 3 }, (_, index) => (
          <ListingCardSkeleton key={index} />
        ))}
      </div>
    );
  }

  if (listings.length === 0) {
    return (
      <EmptyState icon={Heart} title="Henüz favorin yok" action={<ButtonLink href="/ilanlar/">İlanlara göz at</ButtonLink>}>
        Beğendiğin ilanlardaki kalp simgesine dokun; burada toplanır. Favoriler yalnızca bu tarayıcıda saklanır.
        {missing > 0 && " Daha önce eklediğin bazı ilanlar yayından kalktığı için gösterilmiyor."}
      </EmptyState>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-subtle" aria-live="polite">
          {listings.length} favori ilan
          {missing > 0 && ` · ${missing} ilan yayından kalktığı için gösterilmiyor`}
        </p>
        <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)}>
          <Trash2 className="size-4" aria-hidden />
          Tümünü temizle
        </Button>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3">
        {listings.map((listing) => {
          const saved = savedPrices[listing.id];
          const dropped = saved !== undefined && listing.status !== "satildi" && listing.price < saved ? saved - listing.price : 0;
          return (
            <div key={listing.id} className="flex flex-col gap-2">
              <ListingCard listing={listing} headingLevel="h2" compact={phone} />
              {dropped > 0 && (
                <p className="px-1 text-xs font-semibold text-ok">Eklediğinden beri {formatPrice(dropped)} düştü</p>
              )}
            </div>
          );
        })}
      </div>
      <Dialog open={confirmClear} onClose={() => setConfirmClear(false)} title="Favorileri temizle" size="sm">
        <p className="text-sm leading-relaxed text-muted">{listings.length} ilan favorilerinden çıkarılacak. İlanların kendisi silinmez.</p>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setConfirmClear(false)}>
            Vazgeç
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              clearFavorites();
              setConfirmClear(false);
              toast("Favoriler temizlendi");
            }}
          >
            Favorileri temizle
          </Button>
        </div>
      </Dialog>
    </>
  );
};
