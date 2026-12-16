"use client";

import { MessageSquareQuote, ServerOff, Star } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { ReviewStatus } from "@/lib/aftersale";
import { apiGet, apiPost, errorText, serverMode } from "@/lib/api";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { useToast } from "../ui/toast";
import { AdminPageHeader } from "./admin-shell";
import { FilterTabs, RelativeTime } from "./admin-ui";

type AdminReview = {
  id: string;
  saleId: string;
  listingId: string;
  listingTitle: string;
  name: string;
  rating: number;
  text: string;
  status: ReviewStatus;
  createdAt: string;
  publishedAt: string | null;
};

const statusLabel: Record<ReviewStatus, string> = { bekliyor: "Onay bekliyor", yayinda: "Yayında", gizli: "Gizli" };
const statusTone = { bekliyor: "warn", yayinda: "ok", gizli: "outline" } as const;

export const Stars = ({ rating, className }: { rating: number; className?: string }) => (
  <span className={className} role="img" aria-label={`5 üzerinden ${rating} yıldız`}>
    {[1, 2, 3, 4, 5].map((value) => (
      <Star key={value} aria-hidden className={value <= rating ? "inline size-4 fill-current" : "inline size-4 text-line-strong"} />
    ))}
  </span>
);

/**
 * Reviews come only from buyers of a recorded sale. They are shown on the site after approval; the admin can
 * publish or hide a review but never edits its words or its stars.
 */
export const AdminReviews = () => {
  const toast = useToast();
  const [reviews, setReviews] = useState<AdminReview[]>();
  const [filter, setFilter] = useState<ReviewStatus>("bekliyor");
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!serverMode) return;
    apiGet<{ reviews: AdminReview[] }>("admin/reviews")
      .then(({ reviews: found }) => setReviews(found))
      .catch((reason) => setError(errorText(reason)));
  }, []);

  if (!serverMode) {
    return (
      <>
        <AdminPageHeader title="Alıcı Yorumları" />
        <EmptyState icon={ServerOff} title="Bu sayfa sunucu gerektirir">
          Yorumlar kurozen.tr üzerindeki PHP ve MySQL kurulumu ile çalışır.
        </EmptyState>
      </>
    );
  }

  const decide = (review: AdminReview, status: ReviewStatus) => {
    setBusy(review.id);
    setError(undefined);
    apiPost<{ review: AdminReview }>("admin/review", { id: review.id, status })
      .then(({ review: saved }) => {
        setReviews((current) => current?.map((item) => (item.id === saved.id ? saved : item)));
        toast(status === "yayinda" ? "Yorum yayımlandı" : status === "gizli" ? "Yorum gizlendi" : "Yorum onay bekleyenlere alındı");
      })
      .catch((reason) => setError(errorText(reason)))
      .finally(() => setBusy(undefined));
  };

  const count = (status: ReviewStatus) => reviews?.filter((review) => review.status === status).length ?? 0;
  const shown = reviews?.filter((review) => review.status === filter) ?? [];

  return (
    <>
      <AdminPageHeader
        title="Alıcı Yorumları"
        description="Yalnızca satış kaydı olan alıcılar yorum yazabilir. Onayladığın yorumlar sitede 'Doğrulanmış alım' etiketiyle görünür; metin ve puan değiştirilemez."
      />
      <Notice tone="info" className="mb-4">
        Gizleme yalnızca hakaret, başkasının kişisel bilgisi ya da ürünle ilgisi olmayan içerik için. Olumsuz bir yorumu
        yalnızca olumsuz olduğu için gizleme: hem alıcıları yanıltır hem de reklam mevzuatı açısından risklidir.
      </Notice>
      {error && <Notice tone="danger">{error}</Notice>}
      {!reviews ? (
        <LoadingBlock label="Yorumlar yükleniyor" />
      ) : (
        <div className="flex flex-col gap-4">
          <FilterTabs
            label="Yorum durumu"
            value={filter}
            onChange={setFilter}
            options={(["bekliyor", "yayinda", "gizli"] as const).map((status) => ({ value: status, label: statusLabel[status], count: count(status) }))}
          />
          {shown.length === 0 ? (
            <EmptyState icon={MessageSquareQuote} title="Bu listede yorum yok">
              Teslimden bir hafta sonra alıcılara ürünün nasıl gittiğini soran bir e-posta gider; yorumlar oradan gelir.
            </EmptyState>
          ) : (
            shown.map((review) => (
              <article key={review.id} className="rounded-xl border border-line bg-canvas p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{review.name}</p>
                    <Link href={`/yonetim/ilan/?id=${encodeURIComponent(review.listingId)}`} className="text-sm text-muted hover:underline">
                      {review.listingTitle}
                    </Link>
                  </div>
                  <Badge tone={statusTone[review.status]}>{statusLabel[review.status]}</Badge>
                </div>
                <Stars rating={review.rating} className="mt-3 flex gap-0.5 text-fg" />
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{review.text}</p>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-subtle">
                    <RelativeTime iso={review.createdAt} />
                  </p>
                  <div className="flex gap-2">
                    {review.status !== "yayinda" && (
                      <Button size="sm" disabled={busy === review.id} onClick={() => decide(review, "yayinda")}>
                        Yayımla
                      </Button>
                    )}
                    {review.status !== "gizli" && (
                      <Button size="sm" variant="secondary" disabled={busy === review.id} onClick={() => decide(review, "gizli")}>
                        Gizle
                      </Button>
                    )}
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      )}
    </>
  );
};
