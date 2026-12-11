"use client";

import { ArrowLeft, MapPin, MessageCircle, PackageX, Share2, Wallet } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useAdminDemo, useDb } from "@/lib/client-store";
import { isPublic } from "@/lib/domain";
import { categoryLabel, conditionLabel, formatDate, formatPrice } from "@/lib/labels";
import { site, whatsappChat } from "@/lib/site-config";
import { InstagramIcon } from "../icons";
import { PhotoView } from "../photo";
import { Badge, ListingStatusBadge, SampleBadge } from "../ui/badge";
import { Button, ButtonAnchor, ButtonLink } from "../ui/button";
import { cn } from "../ui/cn";
import { EmptyState, Notice, Skeleton } from "../ui/states";
import { FavoriteButton } from "./favorite-button";
import { InterestDialog } from "./interest-dialog";
import { ListingCard } from "./listing-card";
import { ShareDialog } from "./share-dialog";

const DetailSkeleton = () => (
  <div role="status" className="grid gap-10 py-10 lg:grid-cols-[1.3fr_1fr]">
    <span className="sr-only">İlan yükleniyor…</span>
    <Skeleton className="aspect-[4/3] w-full rounded-xl" />
    <div className="flex flex-col gap-4">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-9 w-4/5" />
      <Skeleton className="h-10 w-40" />
      <Skeleton className="h-28 w-full" />
    </div>
  </div>
);

export const ListingDetail = () => {
  const db = useDb();
  const admin = useAdminDemo();
  const id = useSearchParams().get("id") ?? "";
  const listing = db?.listings.find((item) => item.id === id);
  const [activePhoto, setActivePhoto] = useState(0);
  const [interestOpen, setInterestOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const similar = useMemo(
    () =>
      listing && db
        ? db.listings.filter((item) => item.id !== listing.id && item.status === "yayinda" && item.category === listing.category).slice(0, 3)
        : [],
    [db, listing],
  );

  useEffect(() => {
    if (listing) document.title = `${listing.title} · Kurozen Gear`;
  }, [listing]);

  if (!db) return <DetailSkeleton />;

  const visible = listing && (isPublic(listing) || admin);
  if (!listing || !visible) {
    return (
      <div className="py-16">
        <EmptyState
          icon={PackageX}
          title="İlan bulunamadı"
          action={
            <ButtonLink href="/ilanlar/" variant="secondary">
              İlanlara dön
            </ButtonLink>
          }
        >
          Bu ilan kaldırılmış ya da bağlantı hatalı olabilir.
        </EmptyState>
      </div>
    );
  }

  const sold = listing.status === "satildi";
  const photo = listing.photos[Math.min(activePhoto, listing.photos.length - 1)];

  const whatsapp = whatsappChat(`Merhaba, "${listing.title}" ilanı hakkında bilgi almak istiyorum.\n${typeof window === "undefined" ? "" : window.location.href}`);

  return (
    <>
      <nav aria-label="Konum" className="flex items-center gap-2 pt-8 text-sm text-subtle">
        <Link href="/ilanlar/" className="inline-flex items-center gap-1.5 hover:text-fg">
          <ArrowLeft className="size-4" aria-hidden />
          İlanlar
        </Link>
        <span aria-hidden>/</span>
        <Link href={`/ilanlar/?kategori=${listing.category}`} className="hover:text-fg">
          {categoryLabel[listing.category]}
        </Link>
      </nav>

      {!isPublic(listing) && (
        <Notice tone="warn" title="Yönetici önizlemesi" className="mt-6">
          Bu ilanın durumu &ldquo;{listing.status === "taslak" ? "Taslak" : "Yayından kaldırıldı"}&rdquo;; ziyaretçiler bu
          sayfayı göremez.
        </Notice>
      )}

      <div className="grid gap-10 py-8 lg:grid-cols-[1.3fr_1fr] lg:gap-14">
        <div>
          <div className="relative overflow-hidden rounded-xl border border-line">
            <PhotoView photo={photo} imgClassName={cn(sold && "grayscale opacity-70")} />
            <div className="absolute left-4 top-4 flex gap-2">
              {listing.isSample && <SampleBadge />}
              {sold && <Badge tone="inverse">Satıldı</Badge>}
            </div>
          </div>
          {listing.photos.length > 1 && (
            <ul className="mt-3 grid grid-cols-5 gap-3" aria-label="Fotoğraflar">
              {listing.photos.map((item, index) => (
                <li key={item.kind === "url" ? `${item.src}-${index}` : item.id}>
                  <button
                    type="button"
                    onClick={() => setActivePhoto(index)}
                    aria-label={`Fotoğraf ${index + 1}: ${item.alt}`}
                    aria-pressed={index === activePhoto}
                    className={cn(
                      "block w-full overflow-hidden rounded-lg border-2 transition-colors",
                      index === activePhoto ? "border-fg" : "border-transparent opacity-70 hover:opacity-100",
                    )}
                  >
                    <PhotoView photo={item} alt="" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-col">
          <p className="eyebrow">{categoryLabel[listing.category]}</p>
          <h1 className="mt-3 font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">{listing.title}</h1>
          <div className="mt-4 flex flex-wrap gap-2">
            <Badge tone="outline">Kondisyon: {conditionLabel[listing.condition]}</Badge>
            {admin && <ListingStatusBadge status={listing.status} />}
          </div>
          <p className={cn("mt-6 font-display text-4xl font-bold tabular-nums", sold && "text-subtle line-through decoration-2")}>
            {formatPrice(listing.price)}
          </p>
          <p className="mt-4 text-base leading-relaxed text-muted">{listing.summary}</p>

          {sold ? (
            <Notice tone="info" title="Bu ürün satıldı" className="mt-8">
              Benzer ürünler için diğer ilanlara göz atabilir ya da Instagram&rsquo;dan sorabilirsin.
            </Notice>
          ) : (
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button size="lg" className="sm:flex-1" onClick={() => setInterestOpen(true)}>
                İlgileniyorum
              </Button>
              <ButtonAnchor href={site.instagram.dm} size="lg" variant="secondary" className="sm:flex-1">
                <InstagramIcon className="size-4" />
                Instagram&rsquo;dan yaz
                <span className="sr-only">(yeni sekmede açılır)</span>
              </ButtonAnchor>
              {whatsapp && (
                <ButtonAnchor href={whatsapp} size="lg" variant="secondary" className="sm:flex-1">
                  <MessageCircle className="size-4" aria-hidden />
                  WhatsApp
                  <span className="sr-only">(yeni sekmede açılır)</span>
                </ButtonAnchor>
              )}
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-1">
            <FavoriteButton listing={listing} />
            <Button variant="ghost" size="sm" onClick={() => setShareOpen(true)}>
              <Share2 className="size-4" aria-hidden />
              Paylaş
            </Button>
          </div>

          <ul className="mt-8 flex flex-col gap-3 border-t border-line pt-6 text-sm text-muted">
            <li className="flex gap-3">
              <MapPin className="mt-0.5 size-4 shrink-0 text-fg" aria-hidden />
              Satış ve teslim yalnızca {site.serviceArea} içinde.
            </li>
            <li className="flex gap-3">
              <Wallet className="mt-0.5 size-4 shrink-0 text-fg" aria-hidden />
              Sitede ödeme alınmaz; ödeme ve teslim ayrıntıları seninle birlikte belirlenir.
            </li>
          </ul>
          <p className="mt-6 text-xs text-subtle">İlan tarihi: {formatDate(listing.createdAt)}</p>
        </div>
      </div>

      <div className="grid gap-10 border-t border-line py-10 lg:grid-cols-[1.3fr_1fr] lg:gap-14">
        <section aria-labelledby="ozellikler">
          <h2 id="ozellikler" className="font-display text-xl font-bold">
            Teknik özellikler
          </h2>
          {listing.specs.length > 0 ? (
            <dl className="mt-5 divide-y divide-line border-y border-line">
              {listing.specs.map((spec) => (
                <div key={spec.label} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 py-3 text-sm">
                  <dt className="text-subtle">{spec.label}</dt>
                  <dd className="font-medium">{spec.value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-4 text-sm text-muted">Bu ilan için teknik özellik eklenmemiş.</p>
          )}
        </section>
        <section aria-labelledby="aciklama">
          <h2 id="aciklama" className="font-display text-xl font-bold">
            Açıklama
          </h2>
          <div className="mt-5 flex flex-col gap-3 text-[15px] leading-relaxed text-muted">
            {(listing.description || "Açıklama eklenmemiş.").split(/\n{2,}/).map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </section>
      </div>

      {similar.length > 0 && (
        <section aria-labelledby="benzer" className="border-t border-line py-10">
          <h2 id="benzer" className="font-display text-xl font-bold">
            Benzer ilanlar
          </h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {similar.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>
        </section>
      )}

      <ShareDialog listing={listing} open={shareOpen} onClose={() => setShareOpen(false)} />
      {!sold && <InterestDialog listing={listing} open={interestOpen} onClose={() => setInterestOpen(false)} />}
    </>
  );
};
