"use client";

import { ArrowRight, Heart } from "lucide-react";
import Link from "next/link";
import { useListingStat } from "@/lib/listing-stats";
import { categoryLabel, conditionLabel, formatPrice } from "@/lib/labels";
import type { Listing } from "@/lib/types";
import { PhotoView } from "../photo";
import { Badge, SampleBadge } from "../ui/badge";
import { cn } from "../ui/cn";
import { FavoriteIconButton } from "./favorite-button";

export const ListingCard = ({ listing, headingLevel = "h3" }: { listing: Listing; headingLevel?: "h2" | "h3" }) => {
  const sold = listing.status === "satildi";
  const Heading = headingLevel;
  const keySpecs = listing.specs.slice(0, 2);
  const { favorites } = useListingStat(listing.id);
  const photoCount = listing.photos.length;
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-canvas transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[0_12px_32px_-16px_rgb(0_0_0/0.35)] motion-reduce:hover:translate-y-0">
      <div className="relative bg-[#0d0d0e]">
        <PhotoView
          photo={listing.photos[0]}
          className="bg-[#0d0d0e]"
          imgClassName={cn("transition-transform duration-500 ease-out group-hover:scale-[1.04]", sold && "grayscale opacity-60")}
        />
        <div className="absolute left-3 top-3 flex gap-1.5">
          {listing.isSample && <SampleBadge />}
          {sold && <Badge tone="inverse">Satıldı</Badge>}
          {listing.status === "rezerve" && <Badge tone="warn">Rezerve</Badge>}
        </div>
        <FavoriteIconButton listing={listing} className="absolute right-3 top-3" />
        {photoCount > 1 && (
          <span className="absolute bottom-3 right-3 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-medium tabular-nums text-white backdrop-blur">
            {photoCount} fotoğraf
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="eyebrow truncate">{categoryLabel[listing.category]}</p>
          {favorites > 0 && (
            <span className="inline-flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted" title={`${favorites} kişi favorilerine ekledi`}>
              <Heart className="size-3.5 fill-current" aria-hidden />
              {favorites}
              <span className="sr-only">kişi favorilerine ekledi</span>
            </span>
          )}
        </div>
        <Heading className="mt-2 line-clamp-2 font-display text-base font-bold leading-snug">
          <Link href={`/ilan/?id=${listing.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {listing.title}
          </Link>
        </Heading>

        {keySpecs.length > 0 && (
          <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line text-[12px]">
            {keySpecs.map((spec) => (
              <div key={spec.label} className="min-w-0 bg-surface px-3 py-2">
                <dt className="truncate text-subtle">{spec.label}</dt>
                <dd className="mt-0.5 truncate font-semibold text-fg">{spec.value}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          <div>
            <p className={cn("font-display text-xl font-bold tabular-nums", sold && "text-subtle line-through decoration-1")}>
              {formatPrice(listing.price)}
            </p>
            <p className="mt-0.5 text-xs text-subtle">Kondisyon: {conditionLabel[listing.condition]}</p>
          </div>
          <span
            aria-hidden
            className="inline-flex size-9 items-center justify-center rounded-full border border-line text-muted transition-colors group-hover:border-fg group-hover:bg-inverse group-hover:text-inverse-fg"
          >
            <ArrowRight className="size-4" />
          </span>
        </div>
      </div>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-2xl ring-2 ring-fg opacity-0 transition-opacity group-has-[a:focus-visible]:opacity-100"
      />
    </article>
  );
};

export const ListingCardSkeleton = () => (
  <div aria-hidden className="overflow-hidden rounded-2xl border border-line">
    <div className="aspect-[4/3] animate-pulse bg-raised" />
    <div className="flex flex-col gap-3 p-5">
      <div className="h-3 w-20 animate-pulse rounded bg-raised" />
      <div className="h-5 w-4/5 animate-pulse rounded bg-raised" />
      <div className="h-12 w-full animate-pulse rounded-lg bg-raised" />
      <div className="h-6 w-24 animate-pulse rounded bg-raised" />
    </div>
  </div>
);
