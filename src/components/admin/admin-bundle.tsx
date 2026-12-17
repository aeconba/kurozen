"use client";

import { PackageOpen } from "lucide-react";
import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { mutateDb, useDb } from "@/lib/client-store";
import { bundleTotal, setBundleQuote } from "@/lib/domain";
import { formatPrice, listingStatusLabel } from "@/lib/labels";
import type { Interest } from "@/lib/types";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { inputClass } from "../ui/styles";

const digitsOnly = (text: string) => text.replace(/\D/g, "").slice(0, 9);

/**
 * A "Birlikte almak istiyorum" request in the panel: the listings as the visitor saw them, with their status now,
 * and the package price. Saving a new price tells the visitor (SMS/e-posta per the notification settings).
 */
export const AdminBundle = ({ interest }: { interest: Interest }) => {
  const db = useDb();
  const id = useId();
  const items = interest.bundle ?? [];
  const quote = interest.bundleQuote;
  const [editing, setEditing] = useState(!quote);
  const [price, setPrice] = useState(quote ? String(quote.price) : "");
  const [note, setNote] = useState(quote?.note ?? "");
  const [error, setError] = useState<string>();
  if (items.length === 0) return null;
  const total = bundleTotal(items);

  const save = (event: FormEvent) => {
    event.preventDefault();
    const value = Number(price);
    if (!price || !Number.isInteger(value) || value < 1) {
      setError("Paket fiyatını rakamla yaz.");
      return;
    }
    try {
      mutateDb((current) => setBundleQuote(current, interest.id, { price: value, note }, new Date().toISOString()));
      setError(undefined);
      setEditing(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Kaydedilemedi, tekrar dene.");
    }
  };

  return (
    <div className="mt-3 rounded-lg border border-line" data-admin-bundle>
      <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-2">
        <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
          <PackageOpen className="size-3.5" aria-hidden />
          Birlikte alım · {items.length} ilan
        </p>
        <p className="text-xs text-muted">
          Ayrı ayrı <span className="font-semibold tabular-nums text-fg">{formatPrice(total)}</span>
        </p>
      </div>
      <ul className="divide-y divide-line text-sm">
        {items.map((item) => {
          const listing = db?.listings.find((candidate) => candidate.id === item.listingId);
          return (
            <li key={item.listingId} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="min-w-0">
                <Link href={`/yonetim/ilan/?id=${encodeURIComponent(item.listingId)}`} className="block truncate font-medium hover:underline">
                  {item.title}
                </Link>
                <span className="text-xs text-subtle">
                  {listing ? listingStatusLabel[listing.status] : "İlan silinmiş"}
                  {listing && listing.price !== item.price && ` · şimdi ${formatPrice(listing.price)}`}
                </span>
              </span>
              <span className="shrink-0 tabular-nums">{formatPrice(item.price)}</span>
            </li>
          );
        })}
      </ul>
      <div className="border-t border-line p-3">
        {quote && !editing ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <Badge tone="ok">Paket fiyatı: {formatPrice(quote.price)}</Badge>
              {quote.note && <p className="mt-1.5 text-xs text-muted">{quote.note}</p>}
            </div>
            <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
              Değiştir
            </Button>
          </div>
        ) : (
          <form onSubmit={save} noValidate className="flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
              <label htmlFor={`${id}-price`} className="flex flex-col gap-1.5 text-xs font-semibold text-muted">
                Paket fiyatı (₺)
                <input
                  id={`${id}-price`}
                  inputMode="numeric"
                  value={price}
                  onChange={(event) => setPrice(digitsOnly(event.target.value))}
                  placeholder={String(total)}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? `${id}-error` : undefined}
                  className={inputClass(Boolean(error), "h-11 text-sm tabular-nums")}
                />
              </label>
              <label htmlFor={`${id}-note`} className="flex flex-col gap-1.5 text-xs font-semibold text-muted">
                Not (isteğe bağlı, müşteriye gider)
                <input
                  id={`${id}-note`}
                  value={note}
                  maxLength={500}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Örn. üçü birlikte, bu hafta içi"
                  className={inputClass(false, "h-11 text-sm")}
                />
              </label>
            </div>
            {error && (
              <p id={`${id}-error`} className="text-xs font-medium text-danger" role="alert">
                {error}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-subtle">
                {price && Number(price) < total ? `Ayrı ayrı toplamdan ${formatPrice(total - Number(price))} indirim` : "Kaydedince müşteriye haber verilir."}
              </p>
              <div className="flex gap-2">
                {quote && (
                  <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
                    Vazgeç
                  </Button>
                )}
                <Button type="submit" size="sm">
                  Paket fiyatını kaydet
                </Button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
