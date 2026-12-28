"use client";

import { Heart } from "lucide-react";
import { useState } from "react";
import { toggleFavorite, useFavorites, useSession } from "@/lib/client-store";
import type { Listing } from "@/lib/types";
import { SignInDialog } from "../account/sign-in-prompt";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { useToast } from "../ui/toast";

/**
 * Adding a favourite needs an account: a signed-out visitor gets the sign-in dialog instead. Taking one off never
 * does, so favourites kept in this browser from before can still be removed.
 */
const useFavoriteToggle = (listing: Listing) => {
  const toast = useToast();
  const favorites = useFavorites();
  const { ready, session } = useSession();
  const [askSignIn, setAskSignIn] = useState(false);
  const active = Boolean(favorites?.includes(listing.id));
  const toggle = () => {
    if (!active && !session) {
      setAskSignIn(true);
      return;
    }
    try {
      const added = toggleFavorite(listing.id, listing.price);
      toast(added ? "Favorilere eklendi" : "Favorilerden çıkarıldı");
    } catch {
      toast("Favori kaydedilemedi; tarayıcı depolaması kullanılamıyor.", "danger");
    }
  };
  // Mounted only while asked, so a page of listing cards does not carry one dialog per card.
  const signIn = askSignIn && (
    <SignInDialog
      open
      onClose={() => setAskSignIn(false)}
      title="Favorilere Ekle"
      text="Favorilere eklemek için giriş yap. E-posta adresine gelen kodla birkaç saniyede giriş yapabilirsin; hesabın yoksa kayıt olman bir dakika sürer."
    />
  );
  return { active, toggle, ready: favorites !== null && ready, signIn };
};

/** Round heart over a listing photo. Sits above the card's stretched link. */
export const FavoriteIconButton = ({ listing, className }: { listing: Listing; className?: string }) => {
  const { active, toggle, ready, signIn } = useFavoriteToggle(listing);
  const label = active ? `${listing.title}: favorilerden çıkar` : `${listing.title}: favorilere ekle`;
  return (
    <>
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
      {signIn}
    </>
  );
};

/** Labelled button for the listing detail page. */
export const FavoriteButton = ({ listing, className }: { listing: Listing; className?: string }) => {
  const { active, toggle, ready, signIn } = useFavoriteToggle(listing);
  return (
    <>
      <Button variant="ghost" size="sm" aria-pressed={active} disabled={!ready} onClick={toggle} className={className}>
        <Heart className={cn("size-4", active && "fill-current")} aria-hidden />
        {active ? "Favorilerde" : "Favorilere ekle"}
      </Button>
      {signIn}
    </>
  );
};
