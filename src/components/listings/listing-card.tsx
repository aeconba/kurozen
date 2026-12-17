"use client";

import { ArrowRight, ClipboardCheck, Heart } from "lucide-react";
import Link from "next/link";
import { useListingStat } from "@/lib/listing-stats";
import { categoryLabel, conditionLabel, formatPrice, listingExtraLabels } from "@/lib/labels";
import type { Listing } from "@/lib/types";
import { PhotoView } from "../photo";
import { Badge, SampleBadge } from "../ui/badge";
import { cn } from "../ui/cn";
import { CategoryPlaceholder } from "./category-tiles";
import { CompareIconButton } from "./compare-toggle";
import { FavoriteIconButton } from "./favorite-button";
import { PreviousPrice, PriceDropBadge } from "./price-drop";
import { hasReport } from "@/lib/inspection";

export const ListingCard = ({
  listing,
  headingLevel = "h3",
  compact = false,
  showcase = false,
}: {
  listing: Listing;
  headingLevel?: "h2" | "h3";
  /** Two cards side by side on a phone: smaller text, no spec table. */
  compact?: boolean;
  /** Son Satılanlar: a sold item shown as a sale, in full colour and with its price as it sold. */
  showcase?: boolean;
}) => {
  const sold = listing.status === "satildi";
  const dimmed = sold && !showcase;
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
          fallback={<CategoryPlaceholder category={listing.category} className={compact ? "[&>span]:hidden" : undefined} />}
          imgClassName={cn("transition-transform duration-500 ease-out group-hover:scale-[1.04]", dimmed && "grayscale opacity-60")}
        />
        <div className={cn("absolute flex flex-wrap gap-1.5", compact ? "left-2 top-2" : "left-3 top-3")}>
          {listing.isSample && <SampleBadge />}
          {sold && <Badge tone="inverse">Satıldı</Badge>}
          {listing.status === "rezerve" && <Badge tone="warn">Rezerve</Badge>}
          <PriceDropBadge listing={listing} />
          {hasReport(listing) && !sold && (
            <Badge tone="inverse">
              <ClipboardCheck className="size-3" aria-hidden />
              Kontrol raporlu
            </Badge>
          )}
        </div>
        <FavoriteIconButton listing={listing} className={compact ? "absolute right-2 top-2" : "absolute right-3 top-3"} />
        {photoCount > 1 && !compact && (
          <span className="absolute bottom-3 right-3 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-medium tabular-nums text-white backdrop-blur">
            {photoCount} fotoğraf
          </span>
        )}
      </div>

      <div className={cn("flex flex-1 flex-col", compact ? "p-3" : "p-5")}>
        <div className="flex items-center justify-between gap-3">
          <p className={cn("eyebrow truncate", compact && "text-[10px] tracking-[0.14em]")}>
            {listing.brand && !compact ? `${listing.brand} · ` : ""}
            {categoryLabel[listing.category]}
          </p>
          {favorites > 0 && (
            <span className="inline-flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted" title={`${favorites} kişi favorilerine ekledi`}>
              <Heart className="size-3.5 fill-current" aria-hidden />
              {favorites}
              <span className="sr-only">kişi favorilerine ekledi</span>
            </span>
          )}
        </div>
        <Heading className={cn("line-clamp-2 font-display font-bold leading-snug", compact ? "mt-1 text-sm" : "mt-2 text-base")}>
          <Link href={`/ilan/?id=${listing.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {listing.title}
          </Link>
        </Heading>

        {keySpecs.length > 0 && !compact && (
          <dl className={cn("mt-4 grid gap-px overflow-hidden rounded-lg border border-line bg-line text-[12px]", keySpecs.length > 1 ? "grid-cols-2" : "grid-cols-1")}>
            {keySpecs.map((spec) => (
              <div key={spec.label} className="min-w-0 bg-surface px-3 py-2">
                <dt className="truncate text-subtle">{spec.label}</dt>
                <dd className="mt-0.5 truncate font-semibold text-fg">{spec.value}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className={cn("mt-auto flex items-end justify-between gap-3", compact ? "pt-2" : "pt-5")}>
          <div className="min-w-0">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className={cn("font-display font-bold tabular-nums", compact ? "text-base" : "text-xl", dimmed && "text-subtle line-through decoration-1")}>
                {formatPrice(listing.price)}
              </span>
              <PreviousPrice listing={listing} className={compact ? "text-xs" : "text-sm"} />
            </p>
            <p className="mt-0.5 truncate text-xs text-subtle">
              {compact ? conditionLabel[listing.condition] : [`Kondisyon: ${conditionLabel[listing.condition]}`, ...listingExtraLabels(listing)].join(" · ")}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {!sold && <CompareIconButton listing={listing} className={compact ? "size-8" : undefined} />}
            <span
              aria-hidden
              className={cn("inline-flex size-9 items-center justify-center rounded-full border border-line text-muted transition-colors group-hover:border-fg group-hover:bg-inverse group-hover:text-inverse-fg", compact && "hidden")}
            >
              <ArrowRight className="size-4" />
            </span>
          </div>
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
