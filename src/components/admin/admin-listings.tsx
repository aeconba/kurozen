"use client";

import { CopyPlus, Eye, Heart, ImageOff, PackageOpen, Pencil, Plus, Search, Star, Trash2, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { withBase } from "@/lib/base-path";
import { mutateDb, useDb } from "@/lib/client-store";
import { deleteListing, duplicateListing, fold, newId, setListingStatus } from "@/lib/domain";
import { useListingStats } from "@/lib/listing-stats";
import { categories, categoryGroups, categoryLabel, formatPrice, listingStatusLabel, listingStatuses } from "@/lib/labels";
import { removePhotos } from "@/lib/photos";
import type { Listing, ListingCategory, ListingStatus } from "@/lib/types";
import { PhotoView } from "../photo";
import { SampleBadge } from "../ui/badge";
import { Button, ButtonLink, IconButton } from "../ui/button";
import { cn } from "../ui/cn";
import { Dialog } from "../ui/dialog";
import { EmptyState, LoadingBlock } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { AdminPageHeader } from "./admin-shell";
import { FilterTabs, RelativeTime } from "./admin-ui";

type Sort = "guncel" | "fiyat-yuksek" | "fiyat-dusuk" | "en-cok-goruntulenen" | "en-cok-favori";
const sortLabels: Record<Sort, string> = {
  guncel: "Son güncellenen",
  "fiyat-yuksek": "Fiyat (yüksek)",
  "fiyat-dusuk": "Fiyat (düşük)",
  "en-cok-goruntulenen": "En çok görüntülenen",
  "en-cok-favori": "En çok favorilenen",
};

const statusDot: Record<ListingStatus, string> = {
  taslak: "bg-line-strong",
  yayinda: "bg-ok",
  rezerve: "bg-warn",
  satildi: "bg-fg",
  kaldirildi: "bg-danger",
};

const StatusSelect = ({ listing }: { listing: Listing }) => {
  const toast = useToast();
  const id = useId();
  return (
    <div className="relative inline-flex items-center">
      <span
        aria-hidden
        className={cn("pointer-events-none absolute left-3 size-2 rounded-full", statusDot[listing.status])}
      />
      <label htmlFor={id} className="sr-only">
        {listing.title} durumu
      </label>
      <select
        id={id}
        value={listing.status}
        onChange={(event) => {
          const status = event.target.value as ListingStatus;
          if ((status === "yayinda" || status === "rezerve") && listing.photos.length === 0) {
            toast("Yayınlamak için önce fotoğraf ekle", "danger");
            return;
          }
          mutateDb((db) => setListingStatus(db, listing.id, status, new Date().toISOString()));
          toast(`“${listing.title}” → ${listingStatusLabel[status]}`);
        }}
        className={inputClass(false, "h-9 w-40 py-0 pl-7 pr-8 text-sm font-medium sm:w-auto")}
      >
        {listingStatuses.map((status) => (
          <option key={status} value={status}>
            {listingStatusLabel[status]}
          </option>
        ))}
      </select>
    </div>
  );
};

const Flags = ({ listing }: { listing: Listing }) => (
  <>
    {listing.isSample && <SampleBadge />}
    {listing.featured && (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-fg">
        <Star className="size-3 fill-current" aria-hidden />
        Öne çıkan
      </span>
    )}
    {listing.photos.length === 0 && listing.status !== "kaldirildi" && (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-warn">
        <ImageOff className="size-3" aria-hidden />
        Fotoğraf yok
      </span>
    )}
  </>
);

export const AdminListings = () => {
  const db = useDb();
  const toast = useToast();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const ids = { search: useId(), category: useId(), sort: useId() };
  const [toDelete, setToDelete] = useState<Listing | null>(null);

  const statusParam = params.get("durum");
  const status = listingStatuses.includes(statusParam as ListingStatus) ? (statusParam as ListingStatus) : "";
  const categoryParam = params.get("kategori");
  const category = categories.includes(categoryParam as ListingCategory) ? (categoryParam as ListingCategory) : "";
  const sortParam = params.get("sirala") as Sort | null;
  const sort: Sort = sortParam && sortParam in sortLabels ? sortParam : "guncel";
  const q = params.get("q") ?? "";
  const filtered = Boolean(status || category || q);

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const search = next.toString();
    router.replace(search ? `${pathname}?${search}` : pathname, {
      scroll: false,
    });
  };

  const statsFor = useListingStats(db?.listings.map((listing) => listing.id) ?? []);
  const results = useMemo(() => {
    if (!db) return null;
    const text = fold(q.trim());
    return db.listings
      .filter(
        (listing) =>
          (!status || listing.status === status) &&
          (!category || listing.category === category) &&
          (!text || fold(`${listing.title} ${listing.summary}`).includes(text)),
      )
      .sort((a, b) => {
        if (sort === "fiyat-yuksek") return b.price - a.price;
        if (sort === "fiyat-dusuk") return a.price - b.price;
        if (sort === "en-cok-goruntulenen") return (statsFor(b.id).views ?? 0) - (statsFor(a.id).views ?? 0);
        if (sort === "en-cok-favori") return statsFor(b.id).favorites - statsFor(a.id).favorites;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [db, q, status, category, sort, statsFor]);

  const confirmDelete = () => {
    if (!toDelete) return;
    const target = toDelete;
    mutateDb((current) => deleteListing(current, target.id));
    void removePhotos(target.photos);
    setToDelete(null);
    toast(`“${target.title}” silindi`);
  };

  const duplicate = (listing: Listing) => {
    const id = newId("ilan");
    mutateDb((current) => duplicateListing(current, listing.id, id, new Date().toISOString()).db);
    toast("Kopya taslak olarak oluşturuldu; fotoğraf ekleyip yayınlayabilirsin");
    router.push(`/yonetim/ilan/?id=${id}`);
  };

  const countFor = (value: ListingStatus | "") =>
    db?.listings.filter((listing) => !value || listing.status === value).length ?? 0;

  const renderActions = (listing: Listing) => (
    <div className="ml-auto flex items-center">
      <ButtonLink
        href={`/yonetim/ilan/?id=${listing.id}`}
        variant="ghost"
        size="sm"
        aria-label={`${listing.title} ilanını düzenle`}
      >
        <Pencil className="size-4" aria-hidden />
        <span className="max-sm:sr-only">Düzenle</span>
      </ButtonLink>
      <a
        href={withBase(`/ilan/?id=${listing.id}`)}
        target="_blank"
        rel="noopener"
        title="Sitede önizle"
        aria-label={`${listing.title} ilanını sitede önizle (yeni sekme)`}
        className="inline-flex size-9 items-center justify-center rounded-md text-muted hover:bg-raised hover:text-fg"
      >
        <Eye className="size-4" aria-hidden />
      </a>
      <IconButton
        label={`${listing.title} ilanını kopyala`}
        onClick={() => duplicate(listing)}
        className="size-9 text-muted hover:text-fg"
      >
        <CopyPlus className="size-4" aria-hidden />
      </IconButton>
      <IconButton
        label={`${listing.title} ilanını sil`}
        onClick={() => setToDelete(listing)}
        className="size-9 text-danger"
      >
        <Trash2 className="size-4" aria-hidden />
      </IconButton>
    </div>
  );

  return (
    <>
      <AdminPageHeader
        title="İlanlar"
        description="Kurozen Gear adına yayınlanan ilanlar. Ziyaretçiler yalnızca Yayında ve Satıldı olanları görür."
      />

      <FilterTabs
        label="Duruma göre filtrele"
        value={status}
        onChange={(value) => update({ durum: value || null })}
        options={[
          { value: "" as const, label: "Tümü", count: countFor("") },
          ...listingStatuses.map((value) => ({
            value,
            label: listingStatusLabel[value],
            count: countFor(value),
          })),
        ]}
      />

      <div className="mt-4 flex flex-col gap-3 rounded-xl border border-line bg-canvas p-3 md:flex-row md:items-center">
        <div className="relative flex-1">
          <label htmlFor={ids.search} className="sr-only">
            İlan ara
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle"
            aria-hidden
          />
          <input
            id={ids.search}
            type="search"
            placeholder="İlan ara"
            defaultValue={q}
            onChange={(event) => update({ q: event.target.value.trim() || null })}
            className={inputClass(false, "h-10 py-0 pl-9")}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 lg:flex lg:items-center">
          <label htmlFor={ids.category} className="sr-only">
            Kategori
          </label>
          <select
            id={ids.category}
            value={category}
            onChange={(event) => update({ kategori: event.target.value || null })}
            className={inputClass(false, "h-10 min-w-0 py-0 text-sm lg:w-auto")}
          >
            <option value="">Tüm kategoriler</option>
            {categoryGroups.map((group) => (
              <optgroup key={group.id} label={group.label}>
                {group.categories.map((value) => (
                  <option key={value} value={value}>
                    {categoryLabel[value]}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <label htmlFor={ids.sort} className="sr-only">
            Sırala
          </label>
          <select
            id={ids.sort}
            value={sort}
            onChange={(event) =>
              update({
                sirala: event.target.value === "guncel" ? null : event.target.value,
              })
            }
            className={inputClass(false, "h-10 min-w-0 py-0 text-sm lg:w-auto")}
          >
            {Object.entries(sortLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          {filtered && (
            <Button variant="ghost" size="sm" className="col-span-2 justify-self-start" onClick={() => router.replace(pathname)}>
              <X className="size-4" aria-hidden />
              Temizle
            </Button>
          )}
        </div>
      </div>

      <div className="mt-4">
        {results === null && <LoadingBlock label="İlanlar yükleniyor" />}
        {results !== null && results.length === 0 && (
          <EmptyState
            icon={PackageOpen}
            className="bg-canvas"
            title={filtered ? "Bu filtrelere uyan ilan yok" : "Henüz ilan yok"}
            action={
              filtered ? (
                <Button variant="secondary" onClick={() => router.replace(pathname)}>
                  Filtreleri temizle
                </Button>
              ) : (
                <ButtonLink href="/yonetim/ilan/">İlk ilanı oluştur</ButtonLink>
              )
            }
          >
            {filtered ? "Filtreyi değiştirmeyi dene." : "Yayınladığın ilanlar sitede İlanlar sayfasında görünür."}
          </EmptyState>
        )}
        {results !== null && results.length > 0 && (
          <>
            <p className="mb-2 px-1 text-xs text-subtle" aria-live="polite">
              {results.length} ilan
            </p>
            <div className="hidden overflow-x-auto rounded-xl border border-line bg-canvas lg:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line text-xs text-subtle">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">
                      İlan
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">
                      Fiyat
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Durum
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">
                      <span title="Görüntülenme" className="inline-flex items-center gap-1">
                        <Eye className="size-3.5" aria-hidden />
                        <span className="sr-only">Görüntülenme</span>
                      </span>
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">
                      <span title="Favori" className="inline-flex items-center gap-1">
                        <Heart className="size-3.5" aria-hidden />
                        <span className="sr-only">Favori</span>
                      </span>
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Güncellendi
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">
                      <span className="sr-only">İşlemler</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {results.map((listing) => (
                    <tr key={listing.id} data-listing={listing.id} className="transition-colors hover:bg-surface">
                      <td className="w-full min-w-56 max-w-0 px-4 py-3">
                        <div className="flex items-center gap-3">
                          <PhotoView
                            photo={listing.photos[0]}
                            sizes="aspect-[4/3]"
                            className="w-16 shrink-0 rounded-md border border-line"
                            alt=""
                          />
                          <div className="min-w-0">
                            <Link
                              href={`/yonetim/ilan/?id=${listing.id}`}
                              className="block truncate font-semibold hover:underline"
                            >
                              {listing.title}
                            </Link>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-subtle">
                              {categoryLabel[listing.category]}
                              <Flags listing={listing} />
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums">
                        {formatPrice(listing.price)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusSelect listing={listing} />
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted">{statsFor(listing.id).views ?? "—"}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted">{statsFor(listing.id).favorites}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-muted">
                        <RelativeTime iso={listing.updatedAt} />
                      </td>
                      <td className="px-2 py-3">
                        <div className="flex justify-end">{renderActions(listing)}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="flex flex-col gap-2 lg:hidden">
              {results.map((listing) => (
                <li key={listing.id} data-listing={listing.id} className="rounded-xl border border-line bg-canvas p-3">
                  <div className="flex gap-3">
                    <PhotoView
                      photo={listing.photos[0]}
                      sizes="aspect-[4/3]"
                      className="w-24 shrink-0 self-start rounded-md border border-line"
                      alt=""
                    />
                    <div className="min-w-0 flex-1">
                      <Link href={`/yonetim/ilan/?id=${listing.id}`} className="line-clamp-2 text-sm font-semibold">
                        {listing.title}
                      </Link>
                      <p className="mt-0.5 text-sm font-semibold tabular-nums">{formatPrice(listing.price)}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-subtle">
                        {categoryLabel[listing.category]}
                        <Flags listing={listing} />
                      </p>
                      <p className="mt-1 flex items-center gap-3 text-xs tabular-nums text-muted">
                        <span className="inline-flex items-center gap-1">
                          <Eye className="size-3.5" aria-hidden />
                          {statsFor(listing.id).views ?? "—"}
                          <span className="sr-only">görüntülenme</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Heart className="size-3.5" aria-hidden />
                          {statsFor(listing.id).favorites}
                          <span className="sr-only">favori</span>
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                    <StatusSelect listing={listing} />
                    {renderActions(listing)}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <Dialog open={toDelete !== null} onClose={() => setToDelete(null)} title="İlanı sil" size="sm">
        <p className="text-sm leading-relaxed text-muted">
          <span className="font-semibold text-fg">“{toDelete?.title}”</span> ilanı ve fotoğrafları kalıcı olarak
          silinecek. Satıldıysa silmek yerine &ldquo;Satıldı&rdquo; olarak işaretleyebilirsin.
        </p>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setToDelete(null)}>
            Vazgeç
          </Button>
          <Button variant="danger" onClick={confirmDelete}>
            İlanı sil
          </Button>
        </div>
      </Dialog>
    </>
  );
};
