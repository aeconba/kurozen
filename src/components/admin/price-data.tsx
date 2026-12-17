"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Sale } from "@/lib/aftersale";
import { apiGet, serverMode } from "@/lib/api";
import { useDb } from "@/lib/client-store";
import { isPublic } from "@/lib/domain";
import { formatDate, formatPrice } from "@/lib/labels";
import { modelKeys, priceRange } from "@/lib/pricing";
import { Panel } from "./admin-ui";

const YEAR = 365 * 86_400_000;
const SHOWN = 5;
const number = new Intl.NumberFormat("tr-TR");

const Range = ({ values, label }: { values: number[]; label: string }) => {
  const range = priceRange(values);
  return (
    <p className="text-sm">
      <span className="text-muted">{label}: </span>
      {range ? (
        <strong className="tabular-nums">
          {number.format(range.low)} – {number.format(range.high)} ₺
        </strong>
      ) : (
        <span className="text-subtle">aralık için en az 3 kayıt gerekir</span>
      )}
    </p>
  );
};

const daysBetween = (from: string, to: string) => {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
  return Number.isFinite(days) && days >= 0 ? days : null;
};

/**
 * What Kurozen itself paid and sold for the same model (matched by model key), to price an offer or a listing.
 * Only the shop's own records; nothing from outside.
 */
export const PriceData = ({ text, offerId, listingId }: { text: string; offerId?: string; listingId?: string }) => {
  const db = useDb();
  const [sales, setSales] = useState<Sale[]>([]);
  const keys = useMemo(() => modelKeys(text), [text]);
  const key = keys[0] ?? null;

  useEffect(() => {
    if (!serverMode || !key) return;
    let live = true;
    apiGet<{ sales: Sale[] }>("admin/sales")
      .then(({ sales: found }) => live && setSales(found))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [key]);

  const matches = (value: string) => key !== null && modelKeys(value).includes(key);
  const since = Date.now() - YEAR;
  const bought = (db?.offers ?? [])
    .filter((offer) => offer.id !== offerId && offer.status === "kabul-edildi" && !offer.isSample && (offer.quotedPrice ?? 0) > 0)
    .filter((offer) => Date.parse(offer.updatedAt) >= since && matches(`${offer.fields.gpu} ${offer.fields.cpu}`))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const sold = sales
    .filter((sale) => sale.listingId !== listingId && matches(sale.listingTitle) && Date.parse(sale.deliveredAt) >= since)
    .sort((a, b) => b.deliveredAt.localeCompare(a.deliveredAt));
  const onSale = (db?.listings ?? []).filter(
    (listing) => listing.id !== listingId && isPublic(listing) && listing.status !== "satildi" && matches(`${listing.title} ${listing.specs.map((spec) => spec.value).join(" ")}`),
  );
  const listedAt = (id: string) => db?.listings.find((listing) => listing.id === id)?.createdAt;

  // Real purchases and sales only: the preview build has neither.
  if (!serverMode) return null;
  return (
    <Panel title="Fiyat verisi">
      <div className="flex flex-col gap-4 p-5 text-sm">
        {!key ? (
          <p className="text-muted">Model tanınmadı (örn. RTX 3060, RX 6700 XT, i5-12400F, Ryzen 5 5600). Ekran kartı ya da işlemci modelini yazınca burada geçmiş fiyatlar görünür.</p>
        ) : (
          <>
            <p>
              Model: <span className="rounded bg-raised px-1.5 py-0.5 font-mono text-xs text-fg">{key}</span>
              <span className="text-muted"> · son 12 ay</span>
            </p>
            <div className="flex flex-col gap-2">
              <p className="font-semibold">Aldıklarımız · {bought.length} alış</p>
              <Range values={bought.map((offer) => offer.quotedPrice ?? 0)} label="Ödediğimiz" />
              <ul className="flex flex-col divide-y divide-line">
                {bought.slice(0, SHOWN).map((offer) => (
                  <li key={offer.id} className="flex items-center justify-between gap-3 py-1.5">
                    <Link href={`/yonetim/teklif/?id=${encodeURIComponent(offer.id)}`} className="truncate hover:underline">
                      {offer.number} · {formatDate(offer.updatedAt)}
                    </Link>
                    <span className="shrink-0 tabular-nums">{formatPrice(offer.quotedPrice ?? 0)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col gap-2 border-t border-line pt-4">
              <p className="font-semibold">Sattıklarımız · {sold.length} satış</p>
              <Range values={sold.map((sale) => sale.price)} label="Satış fiyatı" />
              <ul className="flex flex-col divide-y divide-line">
                {sold.slice(0, SHOWN).map((sale) => {
                  const listed = listedAt(sale.listingId);
                  const days = listed ? daysBetween(listed, `${sale.deliveredAt}T12:00:00Z`) : null;
                  return (
                    <li key={sale.id} className="flex items-center justify-between gap-3 py-1.5">
                      <span className="truncate">
                        {sale.listingTitle}
                        <span className="text-muted"> · {days === null ? formatDate(`${sale.deliveredAt}T12:00:00`) : `${days} günde satıldı`}</span>
                      </span>
                      <span className="shrink-0 tabular-nums">{formatPrice(sale.price)}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
            {onSale.length > 0 && (
              <div className="flex flex-col gap-2 border-t border-line pt-4">
                <p className="font-semibold">Şu an satışta · {onSale.length}</p>
                <ul className="flex flex-col divide-y divide-line">
                  {onSale.slice(0, SHOWN).map((listing) => (
                    <li key={listing.id} className="flex items-center justify-between gap-3 py-1.5">
                      <Link href={`/yonetim/ilan/?id=${encodeURIComponent(listing.id)}`} className="truncate hover:underline">
                        {listing.title}
                      </Link>
                      <span className="shrink-0 tabular-nums">{formatPrice(listing.price)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </Panel>
  );
};
