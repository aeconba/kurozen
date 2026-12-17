"use client";

import { BadgePercent, Handshake, MapPin, PackageOpen, Wallet, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { clearBundle, MAX_BUNDLE, removeFromBundle, useBundleList } from "@/lib/browser-lists";
import { useDb } from "@/lib/client-store";
import { isPublic } from "@/lib/domain";
import { categoryLabel, conditionLabel, formatPrice, listingStatusLabel } from "@/lib/labels";
import { site } from "@/lib/site-config";
import type { Listing } from "@/lib/types";
import { PhotoView } from "../photo";
import { Badge } from "../ui/badge";
import { Button, ButtonLink } from "../ui/button";
import { cn } from "../ui/cn";
import { EmptyState, LoadingBlock } from "../ui/states";
import { CategoryIcon } from "./category-tiles";
import { InterestDialog } from "./interest-dialog";

const Step = ({ icon: Icon, children }: { icon: typeof Wallet; children: React.ReactNode }) => (
  <li className="flex gap-3">
    <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-raised">
      <Icon className="size-3.5" aria-hidden />
    </span>
    <span className="pt-1">{children}</span>
  </li>
);

/** The "Birlikte al" list: the chosen listings, their total, and one request for a package price. */
export const BundleView = () => {
  const db = useDb();
  const ids = useBundleList();
  /** The listings the open form is for; kept after sending, when the list itself is emptied. */
  const [asking, setAsking] = useState<Listing[] | null>(null);
  const listings = useMemo(
    () =>
      db
        ? ids
            .map((id) => db.listings.find((item) => item.id === id))
            .filter((item): item is Listing => item !== undefined && isPublic(item))
        : null,
    [db, ids],
  );
  // Listings that were removed or unpublished drop out quietly; reserved or sold ones stay, marked, until removed.
  useEffect(() => {
    if (!listings) return;
    const gone = ids.filter((id) => !listings.some((listing) => listing.id === id));
    if (gone.length > 0) removeFromBundle(gone);
  }, [ids, listings]);

  const dialog = asking?.[0] ? (
    <InterestDialog listing={asking[0]} bundle={asking} open onClose={() => setAsking(null)} />
  ) : null;

  if (listings === null) return <LoadingBlock label="Liste yükleniyor" />;

  if (listings.length === 0) {
    return (
      <>
        {dialog}
        <EmptyState
          icon={PackageOpen}
          title="Birlikte al listen boş"
          action={<ButtonLink href="/ilanlar/">İlanlara göz at</ButtonLink>}
        >
          Birlikte almak istediğin ilanlarda &ldquo;Birlikte al&rdquo;a bas. En fazla {MAX_BUNDLE} ilanı tek istekte
          sorabilirsin.
        </EmptyState>
      </>
    );
  }

  const onSale = listings.filter((listing) => listing.status === "yayinda");
  const blocked = listings.length - onSale.length;
  const total = onSale.reduce((sum, listing) => sum + listing.price, 0);
  const ready = onSale.length >= 2 && blocked === 0;

  // The form sits first in both layouts, so it keeps its state (and its "sent" message) when the list empties.
  return (
    <>
      {dialog}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-subtle">
              {listings.length} / {MAX_BUNDLE} ilan · Liste yalnızca bu tarayıcıda saklanır.
            </p>
            <Button variant="ghost" size="sm" onClick={() => clearBundle()}>
              Listeyi temizle
            </Button>
          </div>
          <ul className="mt-3 flex flex-col divide-y divide-line overflow-hidden rounded-2xl border border-line bg-canvas">
            {listings.map((listing) => {
              const available = listing.status === "yayinda";
              return (
                <li key={listing.id} data-bundle-item={listing.id} className="flex items-center gap-4 p-3 sm:p-4">
                  <Link
                    href={`/ilan/?id=${encodeURIComponent(listing.id)}`}
                    tabIndex={-1}
                    aria-hidden
                    className="w-20 shrink-0 sm:w-28"
                  >
                    <PhotoView
                      photo={listing.photos[0]}
                      sizes="aspect-[4/3]"
                      className="rounded-lg border border-line"
                      alt=""
                      fallback={
                        <span className="grid size-full place-items-center bg-[#0d0d0e] text-white/60">
                          <CategoryIcon category={listing.category} className="size-6" />
                        </span>
                      }
                    />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/ilan/?id=${encodeURIComponent(listing.id)}`}
                      className="line-clamp-2 font-display text-[15px] font-bold leading-snug underline-offset-4 hover:underline"
                    >
                      {listing.title}
                    </Link>
                    <p className="mt-1 text-xs text-subtle">
                      {categoryLabel[listing.category]} · {conditionLabel[listing.condition]}
                    </p>
                    <p
                      className={cn(
                        "mt-1.5 font-display font-bold tabular-nums sm:hidden",
                        !available && "text-subtle line-through",
                      )}
                    >
                      {formatPrice(listing.price)}
                    </p>
                    {!available && (
                      <Badge tone="warn" className="mt-2">
                        {listingStatusLabel[listing.status]}: listeden çıkar
                      </Badge>
                    )}
                  </div>
                  <p
                    className={cn(
                      "hidden shrink-0 font-display font-bold tabular-nums sm:block",
                      !available && "text-subtle line-through",
                    )}
                  >
                    {formatPrice(listing.price)}
                  </p>
                  <button
                    type="button"
                    onClick={() => removeFromBundle([listing.id])}
                    aria-label={`Listeden çıkar: ${listing.title}`}
                    title="Listeden çıkar"
                    className="grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-fg"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
          {listings.length < MAX_BUNDLE && (
            <Link href="/ilanlar/" className="mt-3 inline-flex text-sm font-semibold underline underline-offset-4">
              Başka ilan ekle
            </Link>
          )}
        </div>

        <aside
          className="rounded-2xl border border-line bg-surface p-5 sm:p-6 lg:sticky lg:top-24"
          aria-labelledby="birlikte-ozet"
        >
          <h2 id="birlikte-ozet" className="eyebrow">
            Özet
          </h2>
          <dl className="mt-4 flex flex-col gap-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Satıştaki ilan</dt>
              <dd className="font-semibold tabular-nums">{onSale.length}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 border-t border-line pt-3">
              <dt className="text-muted">Ayrı ayrı toplam</dt>
              <dd className="font-display text-2xl font-bold tabular-nums">{formatPrice(total)}</dd>
            </div>
          </dl>
          <ul className="mt-5 flex flex-col gap-3 text-sm text-muted">
            <Step icon={BadgePercent}>İsteğini alınca hepsi için tek bir paket fiyatı hazırlarız.</Step>
            <Step icon={Handshake}>Fiyatı Hesabım&apos;da ve e-postanda görürsün; uygunsa seninle görüşürüz.</Step>
            <Step icon={Wallet}>Bu bir sepet değil: sitede ödeme alınmaz, ilanlar ayrılmaz.</Step>
            <Step icon={MapPin}>Teslim ve ödeme yalnızca {site.serviceArea} içinde, elden.</Step>
          </ul>
          <Button className="mt-6 w-full" size="lg" disabled={!ready} onClick={() => setAsking(onSale)}>
            Birlikte almak istiyorum
          </Button>
          {!ready && (
            <p className="mt-3 text-xs text-subtle" role="status">
              {blocked > 0 ? "Satışta olmayan ilanları listeden çıkar." : "Paket fiyatı için en az 2 ilan seç."}
            </p>
          )}
        </aside>
      </div>
    </>
  );
};
