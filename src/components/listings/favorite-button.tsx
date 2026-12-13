"use client";

import { Heart } from "lucide-react";
import { toggleFavorite, useFavorites } from "@/lib/client-store";
import type { Listing } from "@/lib/types";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { useToast } from "../ui/toast";

const useFavoriteToggle = (listing: Listing) => {
  const toast = useToast();
  const favorites = useFavorites();
  const active = Boolean(favorites?.includes(listing.id));
  const toggle = () => {
    try {
      const added = toggleFavorite(listing.id, listing.price);
      toast(added ? "Favorilere eklendi" : "Favorilerden çıkarıldı");
    } catch {
      toast("Favori kaydedilemedi; tarayıcı depolaması kullanılamıyor.", "danger");
    }
  };
  return { active, toggle, ready: favorites !== null };
};

/** Round heart over a listing photo. Sits above the card's stretched link. */
export const FavoriteIconButton = ({ listing, className }: { listing: Listing; className?: string }) => {
  const { active, toggle, ready } = useFavoriteToggle(listing);
  const label = active ? `${listing.title}: favorilerden çıkar` : `${listing.title}: favorilere ekle`;
  return (
    <button
      type="button"
      aria-label={label}
      title={active ? "Favorilerden çıkar" : "Favorilere ekle"}
      aria-pressed={active}
      disabled={!ready}
      onClick={toggle}
      className={cn(
        "relative z-10 inline-flex size-10 items-center justify-center rounded-full border border-line bg-canvas/90 text-fg shadow-sm backdrop-blur transition-[transform,background-color] duration-150 hover:bg-canvas active:scale-95 disabled:opacity-0",
        className,
      )}
    >
      <Heart className={cn("size-[18px]", active && "fill-current")} aria-hidden />
    </button>
  );
};

/** Labelled button for the listing detail page. */
export const FavoriteButton = ({ listing, className }: { listing: Listing; className?: string }) => {
  const { active, toggle, ready } = useFavoriteToggle(listing);
  return (
    <Button variant="ghost" size="sm" aria-pressed={active} disabled={!ready} onClick={toggle} className={className}>
      <Heart className={cn("size-4", active && "fill-current")} aria-hidden />
      {active ? "Favorilerde" : "Favorilere ekle"}
    </Button>
  );
};
