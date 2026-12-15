"use client";

import { BadgeCheck, Star } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { PublicReview } from "@/lib/aftersale";
import { apiGet, serverMode } from "@/lib/api";
import { formatDate } from "@/lib/labels";
import { SectionHeader } from "../section";
import { cn } from "../ui/cn";

type Data = { reviews: PublicReview[]; count: number; average: number | null };

const SHOWN = 6;

const Stars = ({ rating, size = "size-4" }: { rating: number; size?: string }) => (
  <span className="flex gap-0.5 text-fg" role="img" aria-label={`5 üzerinden ${rating} yıldız`}>
    {[1, 2, 3, 4, 5].map((value) => (
      <Star key={value} aria-hidden className={cn(size, value <= rating ? "fill-current" : "text-line-strong")} />
    ))}
  </span>
);

const average = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** The review of this listing's own buyer first (marked), then the newest others. */
export const orderForListing = (reviews: PublicReview[], listingId?: string) =>
  listingId ? [...reviews.filter((review) => review.listingId === listingId), ...reviews.filter((review) => review.listingId !== listingId)] : reviews;

/**
 * Reviews from buyers of a recorded sale, published by Kurozen. Nothing is shown until there is one, and the
 * average only from three reviews on, so a single opinion never reads as a score. On a listing page
 * (listingId), the review of that item's buyer comes first.
 */
export const BuyerReviews = ({ className, listingId, limit = SHOWN }: { className?: string; listingId?: string; limit?: number }) => {
  const [data, setData] = useState<Data | null>(null);

  useEffect(() => {
    if (!serverMode) return;
    let live = true;
    apiGet<Data>("reviews/public")
      .then((found) => live && setData(found))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  if (!data || data.count === 0) return null;

  return (
    <section aria-labelledby="alici-yorumlari" className={className}>
      <SectionHeader eyebrow="Doğrulanmış alımlar" title="Alıcı yorumları" id="alici-yorumlari">
        Yalnızca Kurozen&apos;den ürün alan ve satışı kayıtlı müşteriler yorum yazabilir. Yorumlar değiştirilmeden
        yayımlanır.
      </SectionHeader>
      {data.average !== null && (
        <p className="mt-6 flex items-center gap-3 text-sm">
          <Stars rating={Math.round(data.average)} size="size-5" />
          <span>
            <strong className="font-display text-lg">{average.format(data.average)}</strong>
            <span className="text-muted"> ortalama · {data.count} yorum</span>
          </span>
        </p>
      )}
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {orderForListing(data.reviews, listingId).slice(0, limit).map((review) => (
          <li key={review.id} className={cn("flex flex-col gap-3 rounded-xl border p-5", review.listingId === listingId ? "border-line-strong" : "border-line")}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Stars rating={review.rating} />
              {review.listingId === listingId && <span className="text-xs font-semibold text-muted">Bu ürünü alanın yorumu</span>}
            </div>
            <blockquote className="text-sm leading-relaxed">{review.text}</blockquote>
            <div className="mt-auto flex flex-col gap-1 border-t border-line pt-3 text-xs">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold">{review.name}</span>
                <span className="inline-flex items-center gap-1 text-ok">
                  <BadgeCheck className="size-3.5" aria-hidden />
                  Doğrulanmış alım
                </span>
              </p>
              <p className="text-muted">
                <Link href={`/ilan/?id=${encodeURIComponent(review.listingId)}`} className="hover:underline">
                  {review.title}
                </Link>
                {review.at && ` · ${formatDate(review.at)}`}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};
