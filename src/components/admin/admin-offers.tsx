"use client";

import { Inbox, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useMemo } from "react";
import { useDb } from "@/lib/client-store";
import { queryOffers, type OfferQuery } from "@/lib/domain";
import { formatDate, offerStatusLabel, offerStatuses } from "@/lib/labels";
import type { OfferStatus } from "@/lib/types";
import { formatTrPhone } from "@/lib/validation";
import { expectedPriceText } from "../offers/offer-summary";
import { OfferStatusBadge, SampleBadge } from "../ui/badge";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { EmptyState, LoadingBlock } from "../ui/states";
import { inputClass } from "../ui/styles";
import { AdminPageHeader } from "./admin-shell";

const sortLabels: Record<OfferQuery["sort"], string> = {
  yeni: "En yeni",
  eski: "En eski",
  "fiyat-azalan": "Beklenen fiyat (yüksek)",
};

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
    sort: (params.get("sirala") as OfferQuery["sort"]) in sortLabels ? (params.get("sirala") as OfferQuery["sort"]) : "yeni",
  };

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const search = next.toString();
    router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
  };

  const results = useMemo(() => (db ? queryOffers(db.offers, query) : null), [db, query.q, query.status, query.from, query.to, query.sort]); // eslint-disable-line react-hooks/exhaustive-deps
  const countFor = (value: OfferStatus | "") => (db ? db.offers.filter((offer) => !value || offer.status === value).length : 0);
  const filtered = Boolean(query.q || query.status || query.from || query.to);

  return (
    <>
      <AdminPageHeader title="Teklifler" description="Kullanıcıların gönderdiği sistem teklifleri." />

      <div role="group" aria-label="Duruma göre filtrele" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
        {(["", ...offerStatuses] as Array<OfferStatus | "">).map((value) => (
          <button
            key={value || "tumu"}
            type="button"
            aria-pressed={query.status === value}
            onClick={() => update({ durum: value || null })}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm transition-colors",
              query.status === value ? "border-fg bg-inverse text-inverse-fg" : "border-line-strong text-muted hover:border-fg hover:text-fg",
            )}
          >
            {value ? offerStatusLabel[value] : "Tümü"}
            <span className="tabular-nums opacity-70">{countFor(value)}</span>
          </button>
        ))}
      </div>

      <div className="mt-5 grid gap-3 md:grid-cols-[1fr_auto_auto_auto]">
        <div className="relative">
          <label htmlFor={ids.q} className="sr-only">
            Teklif ara
          </label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
          <input
            id={ids.q}
            type="search"
            placeholder="No, başlık, bileşen ya da telefon ara"
            defaultValue={query.q}
            onChange={(event) => update({ q: event.target.value.trim() || null })}
            className={inputClass(false, "pl-10")}
          />
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor={ids.from} className="text-xs text-subtle">
            Başlangıç
          </label>
          <input id={ids.from} type="date" value={query.from} onChange={(event) => update({ baslangic: event.target.value || null })} className={inputClass(false, "py-2")} />
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor={ids.to} className="text-xs text-subtle">
            Bitiş
          </label>
          <input id={ids.to} type="date" value={query.to} onChange={(event) => update({ bitis: event.target.value || null })} className={inputClass(false, "py-2")} />
        </div>
        <div>
          <label htmlFor={ids.sort} className="sr-only">
            Sırala
          </label>
          <select id={ids.sort} value={query.sort} onChange={(event) => update({ sirala: event.target.value === "yeni" ? null : event.target.value })} className={inputClass(false, "h-11 py-0")}>
            {Object.entries(sortLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-6">
        {results === null && <LoadingBlock label="Teklifler yükleniyor" />}
        {results !== null && results.length === 0 && (
          <EmptyState
            icon={Inbox}
            title={filtered ? "Bu filtrelere uyan teklif yok" : "Henüz teklif yok"}
            action={filtered ? <Button variant="secondary" onClick={() => router.replace(pathname)}>Filtreleri temizle</Button> : undefined}
          >
            {filtered ? "Aramayı ya da tarih aralığını değiştirmeyi dene." : "Kullanıcılar teklif gönderdiğinde burada listelenir."}
          </EmptyState>
        )}
        {results !== null && results.length > 0 && (
          <>
            <p className="mb-3 text-sm text-subtle" aria-live="polite">
              {results.length} teklif
            </p>
            <div className="hidden overflow-hidden rounded-xl border border-line md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-surface text-xs text-subtle">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">No</th>
                    <th scope="col" className="px-4 py-3 font-medium">Sistem</th>
                    <th scope="col" className="px-4 py-3 font-medium">Satıcı</th>
                    <th scope="col" className="px-4 py-3 font-medium">Tarih</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">Beklenen</th>
                    <th scope="col" className="px-4 py-3 font-medium">Durum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {results.map((offer) => (
                    <tr key={offer.id} className="relative hover:bg-surface">
                      <td className="px-4 py-3.5 font-display text-xs font-semibold tabular-nums text-subtle">{offer.number}</td>
                      <td className="max-w-80 px-4 py-3.5">
                        <Link href={`/yonetim/teklif/?id=${offer.id}`} className="font-semibold after:absolute after:inset-0">
                          {offer.fields.title}
                        </Link>
                        <p className="mt-0.5 truncate text-xs text-subtle">
                          {offer.fields.cpu} · {offer.fields.gpu} · {offer.fields.ram}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 tabular-nums text-muted">
                        {formatTrPhone(offer.ownerPhone)}
                        {offer.isSample && <SampleBadge className="ml-2" />}
                      </td>
                      <td className="px-4 py-3.5 text-muted">{formatDate(offer.createdAt)}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums">{expectedPriceText(offer.fields)}</td>
                      <td className="px-4 py-3.5">
                        <OfferStatusBadge status={offer.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="flex flex-col gap-3 md:hidden">
              {results.map((offer) => (
                <li key={offer.id}>
                  <Link href={`/yonetim/teklif/?id=${offer.id}`} className="block rounded-xl border border-line p-4 hover:bg-surface">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-display text-xs font-semibold tabular-nums text-subtle">{offer.number}</span>
                      <OfferStatusBadge status={offer.status} />
                    </div>
                    <p className="mt-2 font-semibold">{offer.fields.title}</p>
                    <p className="mt-0.5 truncate text-xs text-subtle">
                      {offer.fields.cpu} · {offer.fields.gpu}
                    </p>
                    <p className="mt-2 flex justify-between text-sm text-muted">
                      <span>{formatDate(offer.createdAt)}</span>
                      <span className="tabular-nums">{expectedPriceText(offer.fields)}</span>
                    </p>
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
