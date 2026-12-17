"use client";

import {
  ArrowLeftRight,
  ArrowRight,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronRight,
  Eye,
  Heart,
  MapPin,
  MessageCircle,
  PackageX,
  Pencil,
  Share2,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { PreviousPrice, PriceDropBadge } from "./price-drop";
import { formatAttribute, templates } from "@/lib/attributes";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { recordView, useDb, useFavorites } from "@/lib/client-store";
import { useIsAdmin } from "@/lib/admin-session";
import { useListingStat } from "@/lib/listing-stats";
import { isPublic } from "@/lib/domain";
import { categoryLabel, conditionLabel, formatDate, formatPrice, listingExtraLabels } from "@/lib/labels";
import { usePhone } from "@/lib/use-media";
import { site } from "@/lib/site-config";
import { whatsappLink } from "@/lib/contact-links";
import { useMeeting, useSiteContact } from "@/lib/server-config";
import { InstagramIcon } from "../icons";
import { Badge, ListingStatusBadge, SampleBadge } from "../ui/badge";
import { Button, ButtonAnchor, ButtonLink } from "../ui/button";
import { cn } from "../ui/cn";
import { EmptyState, Notice, Skeleton } from "../ui/states";
import { FavoriteButton } from "./favorite-button";
import { CompareButton } from "./compare-toggle";
import { PriceAlert } from "./price-alert";
import { BuyerReviews } from "../reviews/buyer-reviews";
import { RecentlyViewed } from "./recently-viewed";
import { rememberViewed } from "@/lib/browser-lists";
import { InterestDialog } from "./interest-dialog";
import { ListingCard } from "./listing-card";
import { ListingGallery } from "./listing-gallery";
import { ShareDialog } from "./share-dialog";
import { DevicePassport } from "./device-passport";
import { ListingQuestions } from "./listing-questions";
import { InspectionReport, ReportChip } from "./inspection-report";
import { hasReport, warrantyLabel } from "@/lib/inspection";
import { serverMode } from "@/lib/api";

const DetailSkeleton = () => (
  <div role="status" className="grid gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_400px]">
    <span className="sr-only">İlan yükleniyor…</span>
    <Skeleton className="aspect-[4/3] w-full rounded-2xl" />
    <div className="flex flex-col gap-4 rounded-2xl border border-line p-6">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-9 w-4/5" />
      <Skeleton className="h-10 w-40" />
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-28 w-full" />
    </div>
  </div>
);

const SectionTitle = ({ id, children }: { id: string; children: string }) => (
  <h2 id={id} className="scroll-mt-32 font-display text-xl font-bold tracking-tight">
    {children}
  </h2>
);

/** Jump links to the long page's sections; stays under the site header while reading. */
const SectionNav = ({ items }: { items: { id: string; label: string }[] }) => (
  <nav aria-label="İlan bölümleri" className="sticky top-16 z-20 -mx-4 -mb-4 border-b border-line bg-canvas/95 px-4 backdrop-blur sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
    <ul className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
      {items.map((item) => (
        <li key={item.id} className="shrink-0">
          <a
            href={`#${item.id}`}
            className="-mb-px inline-flex border-b-2 border-transparent px-3 py-3 text-sm font-medium text-muted transition-colors hover:border-line-strong hover:text-fg"
          >
            {item.label}
          </a>
        </li>
      ))}
    </ul>
  </nav>
);

/** What happens after "İlgileniyorum", as the site already describes it. No promises beyond that. */
const steps = [
  { title: "İlgini bildir", text: "Adını ve telefonunu bırak; kayıt veya ödeme gerekmez." },
  { title: "Seninle iletişime geçelim", text: "Ürünün durumu ve sorularını konuşuruz." },
  { title: `${site.serviceArea} içinde teslim`, text: "Ödeme ve teslim ayrıntılarını birlikte belirleriz; sitede ödeme alınmaz." },
];

export const ListingDetail = () => {
  const db = useDb();
  const admin = useIsAdmin();
  const favorites = useFavorites();
  const id = useSearchParams().get("id") ?? "";
  const stats = useListingStat(id);
  const listing = db?.listings.find((item) => item.id === id);
  const [interestOpen, setInterestOpen] = useState(false);
  const [visitOpen, setVisitOpen] = useState(false);
  const meeting = useMeeting();
  const [shareOpen, setShareOpen] = useState(false);
  const phone = usePhone();
  const listingId = listing?.id;
  const publicListing = listing ? isPublic(listing) : false;

  const similar = useMemo(
    () =>
      listing && db
        ? db.listings.filter((item) => item.id !== listing.id && (item.status === "yayinda" || item.status === "rezerve") && item.category === listing.category).slice(0, 3)
        : [],
    [db, listing],
  );

  useEffect(() => {
    if (listing) document.title = `${listing.title} · Kurozen Gear`;
  }, [listing]);

  useEffect(() => {
    if (listingId && publicListing) {
      recordView(listingId);
      rememberViewed(listingId);
    }
  }, [listingId, publicListing]);

  // Every hook runs before the loading return below: a hook after it breaks the page once the data arrives.
  const contact = useSiteContact();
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
  const reserved = listing.status === "rezerve";
  const isFavorite = Boolean(favorites?.includes(listing.id));
  const keySpecs = listing.specs.slice(0, 4);
  // Category details first (in the template's order), then the free-form rows.
  // A free-form row with the same name as a detail ("Soket") would repeat it, so the detail wins.
  const details = (templates[listing.category] ?? []).flatMap((field) => {
    const value = listing.attributes?.[field.key];
    return value === undefined ? [] : [{ label: field.label, value: formatAttribute(field, value) }];
  });
  const named = new Set(details.map((row) => row.label.toLocaleLowerCase("tr")));
  const rows = [...details, ...listing.specs.filter((spec) => !named.has(spec.label.toLocaleLowerCase("tr")))];
  const paragraphs = listing.description.split(/\n{2,}/).filter((paragraph) => paragraph.trim());
  const whatsapp = whatsappLink(
    contact.whatsapp,
    `Merhaba, "${listing.title}" ilanı hakkında bilgi almak istiyorum.\n${typeof window === "undefined" ? "" : window.location.href}`,
  );

  return (
    <div className={cn(!sold && "pb-24 lg:pb-0")}>
      <nav aria-label="Konum" className="pt-8">
        <ol className="flex min-w-0 items-center gap-1.5 text-sm text-subtle">
          <li className="shrink-0">
            <Link href="/ilanlar/" className="hover:text-fg">
              İlanlar
            </Link>
          </li>
          <ChevronRight className="size-3.5 shrink-0" aria-hidden />
          <li className="shrink-0">
            <Link href={`/ilanlar/?kategori=${listing.category}`} className="hover:text-fg">
              {categoryLabel[listing.category]}
            </Link>
          </li>
          <ChevronRight className="size-3.5 shrink-0" aria-hidden />
          <li aria-current="page" className="min-w-0 truncate text-fg">
            {listing.title}
          </li>
        </ol>
      </nav>

      {!isPublic(listing) && (
        <Notice tone="warn" title="Yönetici önizlemesi" className="mt-6">
          Bu ilanın durumu &ldquo;{listing.status === "taslak" ? "Taslak" : "Yayından kaldırıldı"}&rdquo;; ziyaretçiler bu
          sayfayı göremez.
        </Notice>
      )}

      <div className="grid grid-cols-1 gap-8 py-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-x-12 lg:gap-y-12 xl:grid-cols-[minmax(0,1fr)_420px]">
        {/* Photos: first on every screen. */}
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <ListingGallery
            photos={listing.photos}
            title={listing.title}
            category={listing.category}
            dimmed={sold}
            badges={
              <>
                {listing.isSample && <SampleBadge />}
                {sold && <Badge tone="inverse">Satıldı</Badge>}
                {reserved && <Badge tone="warn">Rezerve</Badge>}
              </>
            }
          />
        </div>

        {/* Right column: the buy box, sticky on wide screens. */}
        <aside aria-label="Fiyat ve iletişim" className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="flex flex-col gap-4 lg:sticky lg:top-24">
            {admin && (
              <div className="flex items-center gap-4 rounded-xl border border-dashed border-line-strong px-4 py-2.5 text-sm">
                <span className="sr-only">Yalnızca yönetici görür:</span>
                <span className="inline-flex items-center gap-1.5 tabular-nums" title="Görüntülenme">
                  <Eye className="size-4 text-subtle" aria-hidden />
                  <strong className="font-semibold">{stats.views ?? "—"}</strong>
                  <span className="text-muted">görüntülenme</span>
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums" title="Favori">
                  <Heart className="size-4 text-subtle" aria-hidden />
                  <strong className="font-semibold">{stats.favorites}</strong>
                  <span className="text-muted">favori</span>
                </span>
                <Link
                  href={`/yonetim/ilan/?id=${listing.id}`}
                  className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
                >
                  <Pencil className="size-3.5" aria-hidden />
                  Düzenle
                </Link>
              </div>
            )}
            <div className="rounded-2xl border border-line bg-canvas p-6">
              <div className="flex flex-wrap items-center gap-2">
                <span className="eyebrow">
                  {listing.brand ? `${listing.brand} · ` : ""}
                  {categoryLabel[listing.category]}
                </span>
                {admin && <ListingStatusBadge status={listing.status} />}
              </div>
              <h1 className="mt-3 font-display text-2xl font-bold leading-tight tracking-tight sm:text-[1.75rem]">{listing.title}</h1>
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Ürün bilgisi">
                <li>
                  <Badge tone="outline">Kondisyon: {conditionLabel[listing.condition]}</Badge>
                </li>
                {listingExtraLabels(listing).map((label) => (
                  <li key={label}>
                    <Badge tone="outline">
                      <Check className="size-3" aria-hidden />
                      {label}
                    </Badge>
                  </li>
                ))}
              </ul>
              <ReportChip listing={listing} />

              <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-2">
                <p className={cn("font-display text-4xl font-bold tabular-nums", sold && "text-subtle line-through decoration-2")}>
                  {formatPrice(listing.price)}
                </p>
                <PreviousPrice listing={listing} className="text-lg" />
                <PriceDropBadge listing={listing} className="self-center" />
              </div>
              <PriceAlert listing={listing} />
              {listing.summary && <p className="mt-3 text-[15px] leading-relaxed text-muted">{listing.summary}</p>}

              {sold ? (
                <Notice tone="info" title="Bu ürün satıldı" className="mt-6">
                  Benzer ürünler için diğer ilanlara göz atabilir ya da parça talebi bırakabilirsin.
                </Notice>
              ) : (
                <div className="mt-6 flex flex-col gap-2.5">
                  {reserved && (
                    <Notice tone="warn" title="Bu ürün şu an rezerve" className="mb-1.5">
                      Başka bir alıcıyla görüşme sürüyor. İlgini bırakırsan satış gerçekleşmezse sana ulaşırız.
                    </Notice>
                  )}
                  <Button size="lg" className="w-full" onClick={() => setInterestOpen(true)}>
                    {reserved ? "Sıraya gir" : "İlgileniyorum"}
                  </Button>
                  {meeting && listing.status === "yayinda" && (
                    <Button size="lg" variant="secondary" className="w-full" onClick={() => setVisitOpen(true)}>
                      <CalendarClock className="size-4" aria-hidden />
                      Görmeye Gel
                    </Button>
                  )}
                  <div className={cn("grid gap-2.5", whatsapp && "grid-cols-2")}>
                    <ButtonAnchor href={site.instagram.dm} variant="secondary" className="w-full">
                      <InstagramIcon className="size-4" />
                      Instagram&rsquo;dan yaz
                      <span className="sr-only">(yeni sekmede açılır)</span>
                    </ButtonAnchor>
                    {whatsapp && (
                      <ButtonAnchor href={whatsapp} variant="secondary" className="w-full">
                        <MessageCircle className="size-4" aria-hidden />
                        WhatsApp
                        <span className="sr-only">(yeni sekmede açılır)</span>
                      </ButtonAnchor>
                    )}
                  </div>
                </div>
              )}

              {listing.status === "yayinda" && (
                <p className="mt-4 flex items-start gap-2 text-sm text-muted">
                  <ArrowLeftRight className="mt-0.5 size-4 shrink-0 text-fg" aria-hidden />
                  <span>
                    Elindeki sistemi ya da parçayı ver, farkı öde:{" "}
                    <Link href={`/teklif-olustur/?takas=${encodeURIComponent(listing.id)}`} className="font-semibold text-fg underline underline-offset-4">
                      Takasla yükselt
                    </Link>
                  </span>
                </p>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-1 border-t border-line pt-4">
                <FavoriteButton listing={listing} className="px-2.5" />
                <CompareButton listing={listing} className="px-2.5" />
                <Button variant="ghost" size="sm" onClick={() => setShareOpen(true)} className="px-2.5">
                  <Share2 className="size-4" aria-hidden />
                  Paylaş
                </Button>
              </div>
              {(stats.favorites > 0 || isFavorite) && (
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 px-2.5 text-xs text-muted">
                  {stats.favorites > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <Heart className="size-3.5 fill-current text-fg" aria-hidden />
                      <span>
                        <strong className="font-semibold text-fg tabular-nums">{stats.favorites}</strong> kişi favorilerine ekledi
                      </span>
                    </span>
                  )}
                  {isFavorite && (
                    <Link href="/favoriler/" className="underline underline-offset-4 hover:text-fg">
                      Favorilerini gör
                    </Link>
                  )}
                </p>
              )}

              <ul className="mt-4 flex flex-col gap-3 border-t border-line pt-4 text-sm text-muted">
                {listing.kzWarrantyDays !== undefined && (
                  <li className="flex gap-3">
                    <ShieldCheck className="mt-0.5 size-4 shrink-0 text-fg" aria-hidden />
                    {warrantyLabel(listing.kzWarrantyDays) ? (
                      <span>
                        <Link href="/garanti/" className="font-semibold text-fg underline underline-offset-4">
                          {warrantyLabel(listing.kzWarrantyDays)}
                        </Link>
                        ; teslim gününden başlar.
                      </span>
                    ) : (
                      <span>
                        Garantisiz, olduğu gibi satılır.{" "}
                        <Link href="/garanti/" className="underline underline-offset-4 hover:text-fg">
                          Yasal hakların saklıdır
                        </Link>
                        .
                      </span>
                    )}
                  </li>
                )}
                <li className="flex gap-3">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-fg" aria-hidden />
                  Satış ve teslim yalnızca {site.serviceArea} içinde.
                </li>
                <li className="flex gap-3">
                  <Wallet className="mt-0.5 size-4 shrink-0 text-fg" aria-hidden />
                  Sitede ödeme alınmaz; ödeme ve teslim birlikte belirlenir.
                </li>
                <li className="flex gap-3">
                  <CalendarDays className="mt-0.5 size-4 shrink-0 text-fg" aria-hidden />
                  İlan tarihi: {formatDate(listing.createdAt)}
                </li>
              </ul>
            </div>

          </div>
        </aside>

        {/* Everything to read: below the buy box on phones, under the photos on wide screens. */}
        <div className="flex min-w-0 flex-col gap-10 lg:col-start-1 lg:row-start-2">
          {keySpecs.length > 0 && (
            <section aria-labelledby="one-cikan-ozellikler">
              <h2 id="one-cikan-ozellikler" className="sr-only">
                Öne Çıkan Özellikler
              </h2>
              <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
                {keySpecs.map((spec) => (
                  <div key={spec.label} className="bg-canvas p-4">
                    <dt className="text-xs text-subtle">{spec.label}</dt>
                    <dd className="mt-1.5 font-display text-sm font-bold leading-snug">{spec.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <SectionNav
            items={[
              { id: "ozellikler", label: "Özellikler" },
              { id: "aciklama", label: "Açıklama" },
              ...(hasReport(listing) ? [{ id: "kontrol-raporu", label: "Kontrol Raporu" }] : []),
              ...(serverMode && isPublic(listing) ? [{ id: "sorular", label: "Sorular" }] : []),
              ...(sold ? [] : [{ id: "nasil-alinir", label: "Nasıl Alınır" }]),
            ]}
          />

          <section aria-labelledby="ozellikler">
            <SectionTitle id="ozellikler">Teknik özellikler</SectionTitle>
            {rows.length > 0 ? (
              <dl className="mt-4 grid border-t border-line sm:grid-cols-2 sm:gap-x-8">
                {[...rows, { label: "Kondisyon", value: conditionLabel[listing.condition] }, ...(listing.brand ? [{ label: "Marka", value: listing.brand }] : [])].map(
                  (spec) => (
                    <div key={spec.label} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 border-b border-line py-3 text-sm">
                      <dt className="text-muted">{spec.label}</dt>
                      <dd className="font-medium">{spec.value}</dd>
                    </div>
                  ),
                )}
              </dl>
            ) : (
              <p className="mt-4 text-sm text-muted">Bu ilan için teknik özellik eklenmemiş.</p>
            )}
          </section>

          <section aria-labelledby="aciklama">
            <SectionTitle id="aciklama">Açıklama</SectionTitle>
            <div className="mt-4 flex max-w-prose flex-col gap-4 text-[15px] leading-relaxed text-muted">
              {paragraphs.length > 0 ? paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>) : <p>Açıklama eklenmemiş.</p>}
            </div>
          </section>

          <InspectionReport listing={listing} />

          {serverMode && isPublic(listing) && <DevicePassport listingId={listing.id} />}

          {serverMode && isPublic(listing) && (
            <ListingQuestions listingId={listing.id} title={listing.title} open={listing.status === "yayinda" || listing.status === "rezerve"} />
          )}

          {!sold && (
            <section aria-labelledby="nasil-alinir">
              <SectionTitle id="nasil-alinir">Nasıl satın alınır?</SectionTitle>
              <ol className="mt-4 grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">
                {steps.map((step, index) => (
                  <li key={step.title} className="bg-canvas p-4">
                    <p className="flex items-center gap-2 font-semibold">
                      <span className="font-display text-sm tabular-nums text-subtle">{index + 1}.</span>
                      {step.title}
                    </p>
                    <p className="mt-1 text-sm text-muted">{step.text}</p>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>

      </div>

      <BuyerReviews listingId={listing.id} limit={3} className="border-t border-line py-12" />

      {similar.length > 0 && (
        <section aria-labelledby="benzer" className="border-t border-line py-12">
          <div className="flex items-end justify-between gap-4">
            <SectionTitle id="benzer">Benzer ilanlar</SectionTitle>
            <Link
              href={`/ilanlar/?kategori=${listing.category}`}
              className="inline-flex items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline"
            >
              Tüm {categoryLabel[listing.category].toLocaleLowerCase("tr")} ilanları
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3">
            {similar.map((item) => (
              <ListingCard key={item.id} listing={item} compact={phone} />
            ))}
          </div>
        </section>
      )}

      <RecentlyViewed excludeId={listing.id} className="mt-16" />

      {!sold && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-xl items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs text-muted">{listing.title}</p>
              <p className="font-display text-lg font-bold tabular-nums">{formatPrice(listing.price)}</p>
            </div>
            {whatsapp && (
              <ButtonAnchor href={whatsapp} variant="secondary" className="shrink-0 px-3" aria-label="WhatsApp'tan yaz (yeni sekmede açılır)">
                <MessageCircle className="size-5" aria-hidden />
              </ButtonAnchor>
            )}
            <Button onClick={() => setInterestOpen(true)} className="shrink-0">
              {reserved ? "Sıraya gir" : "İlgileniyorum"}
            </Button>
          </div>
        </div>
      )}

      <ShareDialog listing={listing} open={shareOpen} onClose={() => setShareOpen(false)} />
      {!sold && <InterestDialog listing={listing} open={interestOpen} onClose={() => setInterestOpen(false)} />}
      {!sold && meeting && <InterestDialog listing={listing} open={visitOpen} onClose={() => setVisitOpen(false)} visit />}
    </div>
  );
};
