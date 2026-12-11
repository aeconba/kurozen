"use client";

import { Heart } from "lucide-react";
import Link from "next/link";
import { useDb } from "@/lib/client-store";
import { statsOf } from "@/lib/domain";
import { categoryLabel, conditionLabel, formatPrice } from "@/lib/labels";
import type { Listing } from "@/lib/types";
import { PhotoView } from "../photo";
import { Badge, SampleBadge } from "../ui/badge";
import { cn } from "../ui/cn";
import { FavoriteIconButton } from "./favorite-button";

export const ListingCard = ({ listing, headingLevel = "h3" }: { listing: Listing; headingLevel?: "h2" | "h3" }) => {
  const sold = listing.status === "satildi";
  const Heading = headingLevel;
  const keySpecs = listing.specs.slice(0, 3);
  const db = useDb();
  const favorites = db ? statsOf(db, listing.id).favorites : 0;
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-line bg-canvas transition-colors duration-200 hover:border-line-strong">
      <div className="relative">
        <PhotoView
          photo={listing.photos[0]}
          imgClassName={cn("transition-transform duration-500 ease-out group-hover:scale-[1.03]", sold && "grayscale opacity-60")}
        />
        <div className="absolute left-3 top-3 flex gap-1.5">
          {listing.isSample && <SampleBadge />}
          {sold && <Badge tone="inverse">Satıldı</Badge>}
        </div>
        <FavoriteIconButton listing={listing} className="absolute right-3 top-3" />
      </div>
      <div className="flex flex-1 flex-col p-5">
        <p className="eyebrow">{categoryLabel[listing.category]}</p>
        <Heading className="mt-2 font-display text-base font-bold leading-snug">
          <Link href={`/ilan/?id=${listing.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {listing.title}
          </Link>
        </Heading>
        {keySpecs.length > 0 && (
          <dl className="mt-4 flex flex-col gap-1.5 border-t border-line pt-4 text-[13px]">
            {keySpecs.map((spec) => (
              <div key={spec.label} className="flex justify-between gap-4">
                <dt className="shrink-0 text-subtle">{spec.label}</dt>
                <dd className="truncate text-right text-fg">{spec.value}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          <p className={cn("font-display text-xl font-bold tabular-nums", sold && "text-subtle line-through decoration-1")}>
            {formatPrice(listing.price)}
          </p>
          <p className="flex items-center gap-2.5 text-xs text-subtle">
            {favorites > 0 && (
              <span className="inline-flex items-center gap-1 tabular-nums text-muted" title={`${favorites} kişi favorilerine ekledi`}>
                <Heart className="size-3.5 fill-current" aria-hidden />
                {favorites}
                <span className="sr-only">kişi favorilerine ekledi</span>
              </span>
            )}
            Durum: {conditionLabel[listing.condition]}
          </p>
        </div>
      </div>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-xl ring-2 ring-fg opacity-0 transition-opacity group-has-[a:focus-visible]:opacity-100"
      />
    </article>
  );
};

export const ListingCardSkeleton = () => (
  <div aria-hidden className="overflow-hidden rounded-xl border border-line">
    <div className="aspect-[4/3] animate-pulse bg-raised" />
    <div className="flex flex-col gap-3 p-5">
      <div className="h-3 w-20 animate-pulse rounded bg-raised" />
      <div className="h-5 w-4/5 animate-pulse rounded bg-raised" />
      <div className="h-16 w-full animate-pulse rounded bg-raised" />
      <div className="h-6 w-24 animate-pulse rounded bg-raised" />
    </div>
  </div>
);
