"use client";

import { CalendarClock } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { useDb } from "@/lib/client-store";
import { bundleTotal, interestsOf } from "@/lib/domain";
import { serverMode } from "@/lib/api";
import { formatDate, formatPrice } from "@/lib/labels";
import { useMeeting } from "@/lib/server-config";
import type { Interest } from "@/lib/types";
import { formatVisit } from "@/lib/visits";
import { Badge } from "../ui/badge";

const VisitStatus = ({ interest, place }: { interest: Interest; place: string }) => {
  const visit = interest.visit;
  if (visit?.status === "onaylandi" && visit.time) {
    return (
      <div className="flex flex-col items-start gap-1.5">
        <Badge tone="ok">Onaylandı: {formatVisit(visit.time)}</Badge>
        {place && <p className="text-xs text-muted">Buluşma yeri: {place}</p>}
      </div>
    );
  }
  if (visit?.status === "onerildi" && visit.time) {
    return (
      <div className="flex flex-col items-start gap-1.5">
        <Badge tone="warn">Önerilen: {formatVisit(visit.time)}</Badge>
        <p className="text-xs text-muted">Uymuyorsa bize yaz.</p>
      </div>
    );
  }
  if (visit) return <Badge tone="outline">Zaman bekleniyor</Badge>;
  return null;
};

/** The package price of a "Birlikte almak istiyorum" request, once the admin has written it. */
const BundleStatus = ({ interest }: { interest: Interest }) => {
  const quote = interest.bundleQuote;
  const total = bundleTotal(interest.bundle ?? []);
  if (!quote) return <Badge tone="outline">Paket fiyatı hazırlanıyor</Badge>;
  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <Badge tone="ok">Paket fiyatı: {formatPrice(quote.price)}</Badge>
      {quote.price < total && <p className="text-xs text-muted">Ayrı ayrı {formatPrice(total)} yerine</p>}
      {quote.note && <p className="max-w-xs text-xs text-muted sm:text-right">{quote.note}</p>}
    </div>
  );
};

/** Hesabım → the listings this visitor said they were interested in, with the visit time once the admin sets it. */
export const MyInterests = ({ phone }: { phone: string }) => {
  const db = useDb();
  const meeting = useMeeting();
  const interests = useMemo(
    () => (db ? (serverMode ? [...db.interests].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : interestsOf(db, phone)) : null),
    [db, phone],
  );

  if (!db || !interests || interests.length === 0) return null;
  const place = meeting?.place ?? "";

  return (
    <section id="ilgilerim" aria-labelledby="ilgilerim-baslik" className="scroll-mt-32">
      <h2 id="ilgilerim-baslik" className="font-display text-2xl font-bold">
        İlgilendiğim İlanlar
      </h2>
      <ul className="mt-5 flex flex-col divide-y divide-line rounded-xl border border-line">
        {interests.map((interest) => {
          const listing = db.listings.find((item) => item.id === interest.listingId);
          return (
            <li key={interest.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 gap-3">
                <CalendarClock className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
                <div className="min-w-0">
                  {listing && !interest.bundle ? (
                    <Link
                      href={`/ilan/?id=${encodeURIComponent(interest.listingId)}`}
                      className="line-clamp-2 font-display font-bold leading-snug underline-offset-4 hover:underline"
                    >
                      {interest.listingTitle}
                    </Link>
                  ) : (
                    <p className={interest.bundle ? "font-display font-bold leading-snug" : "font-display font-bold leading-snug text-subtle"}>
                      {interest.bundle ? `Birlikte alım · ${interest.bundle.length} ilan` : interest.listingTitle}
                    </p>
                  )}
                  <p className="mt-0.5 text-xs text-subtle">
                    Gönderildi: {formatDate(interest.createdAt)}
                    {!listing && !interest.bundle && " · İlan artık yayında değil"}
                  </p>
                  {interest.bundle && (
                    <ul className="mt-2 flex flex-col gap-1 text-sm text-muted" aria-label="Birlikte istenen ilanlar">
                      {interest.bundle.map((item) => (
                        <li key={item.listingId} className="flex justify-between gap-4">
                          <Link href={`/ilan/?id=${encodeURIComponent(item.listingId)}`} className="min-w-0 truncate underline-offset-4 hover:text-fg hover:underline">
                            {item.title}
                          </Link>
                          <span className="shrink-0 tabular-nums">{formatPrice(item.price)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              <div className="flex flex-col items-start gap-2 pl-7 sm:items-end sm:pl-0">
                {interest.bundle && <BundleStatus interest={interest} />}
                <VisitStatus interest={interest} place={place} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
