"use client";

import { Eye, PackageOpen, Pencil, Plus, Search, Star, Trash2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { mutateDb, useDb } from "@/lib/client-store";
import { deleteListing, setListingStatus } from "@/lib/domain";
import { categoryLabel, formatDate, formatPrice, listingStatusLabel, listingStatuses } from "@/lib/labels";
import { removePhotos } from "@/lib/photos";
import type { Listing, ListingStatus } from "@/lib/types";
import { PhotoView } from "../photo";
import { SampleBadge } from "../ui/badge";
import { Button, ButtonLink, IconButton } from "../ui/button";
import { cn } from "../ui/cn";
import { Dialog } from "../ui/dialog";
import { EmptyState, LoadingBlock } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { AdminPageHeader } from "./admin-shell";
import { withBase } from "@/lib/base-path";

const fold = (text: string) => text.toLocaleLowerCase("tr");

const StatusSelect = ({ listing }: { listing: Listing }) => {
  const toast = useToast();
  const id = useId();
  return (
    <>
      <label htmlFor={id} className="sr-only">
        {listing.title} durumu
      </label>
      <select
        id={id}
        value={listing.status}
        onChange={(event) => {
          const status = event.target.value as ListingStatus;
          if (status === "yayinda" && listing.photos.length === 0) {
            toast("Yayınlamak için önce fotoğraf ekle", "danger");
            return;
          }
          mutateDb((db) => setListingStatus(db, listing.id, status, new Date().toISOString()));
          toast(`“${listing.title}” → ${listingStatusLabel[status]}`);
        }}
        className={inputClass(false, "h-9 w-auto py-0 pr-8 text-sm")}
      >
        {listingStatuses.map((status) => (
          <option key={status} value={status}>
            {listingStatusLabel[status]}
          </option>
        ))}
      </select>
    </>
  );
};

export const AdminListings = () => {
  const db = useDb();
  const toast = useToast();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const searchId = useId();
  const [toDelete, setToDelete] = useState<Listing | null>(null);

  const statusParam = params.get("durum");
  const status = listingStatuses.includes(statusParam as ListingStatus) ? (statusParam as ListingStatus) : "";
  const q = params.get("q") ?? "";

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const search = next.toString();
    router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
  };

  const results = useMemo(() => {
    if (!db) return null;
    const text = fold(q.trim());
    return [...db.listings]
      .filter((listing) => (!status || listing.status === status) && (!text || fold(`${listing.title} ${listing.summary}`).includes(text)))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [db, q, status]);

  const confirmDelete = () => {
    if (!toDelete) return;
    const target = toDelete;
    mutateDb((current) => deleteListing(current, target.id));
    void removePhotos(target.photos);
    setToDelete(null);
    toast(`“${target.title}” silindi`);
  };

  const countFor = (value: ListingStatus | "") => db?.listings.filter((listing) => !value || listing.status === value).length ?? 0;

  return (
    <>
      <AdminPageHeader
        title="İlanlar"
        description="Kurozen Gear adına yayınlanan ilanlar."
        actions={
          <ButtonLink href="/yonetim/ilan/">
            <Plus className="size-4" aria-hidden />
            Yeni ilan
          </ButtonLink>
        }
      />

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div role="group" aria-label="Duruma göre filtrele" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          {(["", ...listingStatuses] as Array<ListingStatus | "">).map((value) => (
            <button
              key={value || "tumu"}
              type="button"
              aria-pressed={status === value}
              onClick={() => update({ durum: value || null })}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm transition-colors",
                status === value ? "border-fg bg-inverse text-inverse-fg" : "border-line-strong text-muted hover:border-fg hover:text-fg",
              )}
            >
              {value ? listingStatusLabel[value] : "Tümü"}
              <span className="tabular-nums opacity-70">{countFor(value)}</span>
            </button>
          ))}
        </div>
        <div className="relative md:ml-auto md:w-72">
          <label htmlFor={searchId} className="sr-only">
            İlan ara
          </label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
          <input
            id={searchId}
            type="search"
            placeholder="İlan ara"
            defaultValue={q}
            onChange={(event) => update({ q: event.target.value.trim() || null })}
            className={inputClass(false, "pl-10")}
          />
        </div>
      </div>

      <div className="mt-6">
        {results === null && <LoadingBlock label="İlanlar yükleniyor" />}
        {results !== null && results.length === 0 && (
          <EmptyState
            icon={PackageOpen}
            title={q || status ? "Bu filtrelere uyan ilan yok" : "Henüz ilan yok"}
            action={<ButtonLink href="/yonetim/ilan/">İlk ilanı oluştur</ButtonLink>}
          >
            {q || status ? "Filtreyi değiştirmeyi dene." : "Yayınladığın ilanlar sitede İlanlar sayfasında görünür."}
          </EmptyState>
        )}
        {results !== null && results.length > 0 && (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {results.map((listing) => (
              <li key={listing.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <PhotoView photo={listing.photos[0]} className="w-20 shrink-0 rounded-md" />
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-xs text-subtle">
                      {categoryLabel[listing.category]}
                      <span aria-hidden>·</span>
                      {formatDate(listing.updatedAt)}
                      {listing.isSample && <SampleBadge />}
                      {listing.featured && (
                        <span className="inline-flex items-center gap-1 text-fg">
                          <Star className="size-3 fill-current" aria-hidden />
                          Öne çıkan
                        </span>
                      )}
                    </p>
                    <Link href={`/yonetim/ilan/?id=${listing.id}`} className="mt-1 block truncate font-semibold hover:underline">
                      {listing.title}
                    </Link>
                    <p className="mt-0.5 text-sm tabular-nums text-muted">{formatPrice(listing.price)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 sm:shrink-0">
                  <StatusSelect listing={listing} />
                  <ButtonLink href={`/yonetim/ilan/?id=${listing.id}`} variant="ghost" size="sm" className="ml-1">
                    <Pencil className="size-4" aria-hidden />
                    Düzenle
                  </ButtonLink>
                  <a
                    href={withBase(`/ilan/?id=${listing.id}`)}
                    target="_blank"
                    rel="noopener"
                    title="Sitede önizle"
                    aria-label={`${listing.title} ilanını sitede önizle (yeni sekme)`}
                    className="inline-flex size-10 items-center justify-center rounded-md hover:bg-raised"
                  >
                    <Eye className="size-4" aria-hidden />
                  </a>
                  <IconButton label={`${listing.title} ilanını sil`} onClick={() => setToDelete(listing)} className="text-danger">
                    <Trash2 className="size-4" aria-hidden />
                  </IconButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Dialog open={toDelete !== null} onClose={() => setToDelete(null)} title="İlanı sil" size="sm">
        <p className="text-sm leading-relaxed text-muted">
          <span className="font-semibold text-fg">“{toDelete?.title}”</span> ilanı ve fotoğrafları kalıcı olarak silinecek. Satıldıysa
          silmek yerine &ldquo;Satıldı&rdquo; olarak işaretleyebilirsin.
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
