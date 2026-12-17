"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, Inbox, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo } from "react";
import { waitingSince } from "@/lib/admin";
import { useDb } from "@/lib/client-store";
import { queryOffers, type OfferQuery } from "@/lib/domain";
import { offerStatusLabel, offerStatuses } from "@/lib/labels";
import type { Offer, OfferStatus } from "@/lib/types";
import { formatTrPhone } from "@/lib/validation";
import { expectedPriceText } from "../offers/offer-summary";
import { PhotoView } from "../photo";
import { OfferStatusBadge, SampleBadge } from "../ui/badge";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { EmptyState, LoadingBlock } from "../ui/states";
import { inputClass } from "../ui/styles";
import { AdminPageHeader } from "./admin-shell";
import { FilterTabs, RelativeTime } from "./admin-ui";

/** The review page pages through the list in the order it was last shown here. */
export const OFFER_ORDER_KEY = "kurozen:admin-offer-order";

const sortLabels: Record<OfferQuery["sort"], string> = {
  yeni: "En yeni",
  eski: "En eski",
  "fiyat-azalan": "Beklenen fiyat (yüksek)",
};

const specLine = (offer: Offer) =>
  [offer.fields.cpu, offer.fields.gpu, offer.fields.ram].filter((part) => part.trim()).join(" · ");

const SortHeader = ({
  label,
  active,
  direction,
  onClick,
}: {
  label: string;
  active: boolean;
  direction?: "asc" | "desc";
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    className={cn("inline-flex items-center gap-1 font-medium hover:text-fg", active && "text-fg")}
  >
    {label}
    {!active ? (
      <ArrowUpDown className="size-3" aria-hidden />
    ) : direction === "asc" ? (
      <ArrowUp className="size-3" aria-hidden />
    ) : (
      <ArrowDown className="size-3" aria-hidden />
    )}
  </button>
);

export const AdminOffers = () => {
  const db = useDb();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const ids = { q: useId(), from: useId(), to: useId(), sort: useId() };

  const status = params.get("durum");
  const query: OfferQuery = {
    q: params.get("q") ?? "",
    status: offerStatuses.includes(status as OfferStatus) ? (status as OfferStatus) : "",
    from: params.get("baslangic") ?? "",
    to: params.get("bitis") ?? "",
    sort:
      (params.get("sirala") as OfferQuery["sort"]) in sortLabels
        ? (params.get("sirala") as OfferQuery["sort"])
        : "yeni",
  };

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

  const results = useMemo(
    () => (db ? queryOffers(db.offers, query) : null),
    [db, query.q, query.status, query.from, query.to, query.sort],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const countFor = (value: OfferStatus | "") =>
    db ? db.offers.filter((offer) => !value || offer.status === value).length : 0;
  const filtered = Boolean(query.q || query.status || query.from || query.to);

  useEffect(() => {
    if (results) sessionStorage.setItem(OFFER_ORDER_KEY, JSON.stringify(results.map((offer) => offer.id)));
  }, [results]);

  const href = (offer: Offer) => `/yonetim/teklif/?id=${offer.id}`;

  return (
    <>
      <AdminPageHeader
        title="Teklifler"
        description="Kullanıcıların gönderdiği sistemler. Satıra tıklayıp incele, karar ver."
      />

      <FilterTabs
        label="Duruma göre filtrele"
        value={query.status}
        onChange={(value) => update({ durum: value || null })}
        options={[
          { value: "" as const, label: "Tümü", count: countFor("") },
          ...offerStatuses.map((value) => ({
            value,
            label: offerStatusLabel[value],
            count: countFor(value),
          })),
        ]}
      />

      <div className="mt-4 flex flex-col gap-3 rounded-xl border border-line bg-canvas p-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <label htmlFor={ids.q} className="sr-only">
            Teklif ara
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle"
            aria-hidden
          />
          <input
            id={ids.q}
            type="search"
            placeholder="No, başlık, bileşen ya da telefon ara"
            defaultValue={query.q}
            onChange={(event) => update({ q: event.target.value.trim() || null })}
            className={inputClass(false, "h-10 py-0 pl-9")}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 lg:flex lg:items-center">
          <div className="flex min-w-0 flex-col gap-1 lg:flex-row lg:items-center lg:gap-2">
            <label htmlFor={ids.from} className="text-xs text-subtle">
              Başlangıç
            </label>
            <input
              id={ids.from}
              type="date"
              value={query.from}
              onChange={(event) => update({ baslangic: event.target.value || null })}
              className={inputClass(false, "h-10 min-w-0 py-0 text-sm lg:w-auto")}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1 lg:flex-row lg:items-center lg:gap-2">
            <label htmlFor={ids.to} className="text-xs text-subtle">
              Bitiş
            </label>
            <input
              id={ids.to}
              type="date"
              value={query.to}
              onChange={(event) => update({ bitis: event.target.value || null })}
              className={inputClass(false, "h-10 min-w-0 py-0 text-sm lg:w-auto")}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor={ids.sort} className="sr-only">
            Sırala
          </label>
          <select
            id={ids.sort}
            value={query.sort}
            onChange={(event) =>
              update({
                sirala: event.target.value === "yeni" ? null : event.target.value,
              })
            }
            className={inputClass(false, "h-10 flex-1 py-0 text-sm lg:w-auto lg:flex-none")}
          >
            {Object.entries(sortLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          {filtered && (
            <Button variant="ghost" size="sm" onClick={() => router.replace(pathname)}>
              <X className="size-4" aria-hidden />
              Temizle
            </Button>
          )}
        </div>
      </div>

      <div className="mt-4">
        {results === null && <LoadingBlock label="Teklifler yükleniyor" />}
        {results !== null && results.length === 0 && (
          <EmptyState
            icon={Inbox}
            className="bg-canvas"
            title={filtered ? "Bu filtrelere uyan teklif yok" : "Henüz teklif yok"}
            action={
              filtered ? (
                <Button variant="secondary" onClick={() => router.replace(pathname)}>
                  Filtreleri temizle
                </Button>
              ) : undefined
            }
          >
            {filtered
              ? "Aramayı ya da tarih aralığını değiştirmeyi dene."
              : "Kullanıcılar teklif gönderdiğinde burada listelenir."}
          </EmptyState>
        )}
        {results !== null && results.length > 0 && (
          <>
            <p className="mb-2 px-1 text-xs text-subtle" aria-live="polite">
              {results.length} teklif
              {filtered ? ` · ${countFor("")} içinden` : ""}
            </p>
            <div className="hidden overflow-x-auto rounded-xl border border-line bg-canvas md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line text-xs text-subtle">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Sistem
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Satıcı
                    </th>
                    <th
                      scope="col"
                      aria-sort={query.sort === "yeni" ? "descending" : query.sort === "eski" ? "ascending" : "none"}
                      className="px-4 py-3"
                    >
                      <SortHeader
                        label="Geldi"
                        active={query.sort !== "fiyat-azalan"}
                        direction={query.sort === "eski" ? "asc" : "desc"}
                        onClick={() =>
                          update({
                            sirala: query.sort === "yeni" ? "eski" : null,
                          })
                        }
                      />
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Bekleme
                    </th>
                    <th
                      scope="col"
                      aria-sort={query.sort === "fiyat-azalan" ? "descending" : "none"}
                      className="px-4 py-3 text-right"
                    >
                      <SortHeader
                        label="Beklenen"
                        active={query.sort === "fiyat-azalan"}
                        direction="desc"
                        onClick={() =>
                          update({
                            sirala: query.sort === "fiyat-azalan" ? null : "fiyat-azalan",
                          })
                        }
                      />
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Durum
                    </th>
                    <th scope="col" className="w-10">
                      <span className="sr-only">Aç</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {results.map((offer) => (
                    <tr key={offer.id} className="group relative transition-colors hover:bg-surface">
                      <td className="w-full min-w-56 max-w-0 px-4 py-3">
                        <div className="flex items-center gap-3">
                          <PhotoView
                            photo={offer.photos[0]}
                            sizes="aspect-square"
                            className="w-11 shrink-0 rounded-md border border-line"
                            alt=""
                          />
                          <div className="min-w-0">
                            <Link
                              href={href(offer)}
                              className="block truncate font-semibold after:absolute after:inset-0"
                            >
                              {offer.fields.title}
                            </Link>
                            <p className="truncate text-xs text-subtle">
                              <span className="font-display font-semibold tabular-nums">{offer.number}</span> ·{" "}
                              {specLine(offer)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 tabular-nums text-muted">
                        {formatTrPhone(offer.ownerPhone)}
                        {offer.isSample && <SampleBadge className="ml-2" />}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-muted">
                        <RelativeTime iso={offer.createdAt} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-muted">
                        {offer.status === "inceleniyor" ? (
                          <RelativeTime iso={waitingSince(offer)} mode="waiting" />
                        ) : (
                          <span className="text-subtle">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums">
                        {expectedPriceText(offer.fields)}
                      </td>
                      <td className="px-4 py-3">
                        <OfferStatusBadge status={offer.status} />
                      </td>
                      <td className="pr-3">
                        <ChevronRight
                          className="size-4 text-subtle transition-transform group-hover:translate-x-0.5"
                          aria-hidden
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="flex flex-col gap-2 md:hidden">
              {results.map((offer) => (
                <li key={offer.id}>
                  <Link
                    href={href(offer)}
                    className="flex gap-3 rounded-xl border border-line bg-canvas p-3 active:bg-surface"
                  >
                    <PhotoView
                      photo={offer.photos[0]}
                      sizes="aspect-square"
                      className="w-16 shrink-0 self-start rounded-md border border-line"
                      alt=""
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="line-clamp-2 text-sm font-semibold">{offer.fields.title}</p>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-subtle">
                        {offer.number} · {specLine(offer)}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        <OfferStatusBadge status={offer.status} />
                        <span className="text-sm font-semibold tabular-nums">{expectedPriceText(offer.fields)}</span>
                        <span className="text-xs text-subtle">
                          <RelativeTime iso={offer.createdAt} />
                        </span>
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </>
  );
};
