import { ArrowLeftRight } from "lucide-react";
import Link from "next/link";
import { tradeInfo } from "@/lib/domain";
import { formatPrice } from "@/lib/labels";
import type { OfferTrade, TradeListing } from "@/lib/types";
import { Notice } from "../ui/states";

/** Who pays the difference, in the reader's words. */
const differenceText = (difference: number, audience: "seller" | "admin") => {
  if (difference === 0) return "Fark yok";
  const amount = formatPrice(Math.abs(difference));
  if (difference > 0) return `${amount} farkı ${audience === "seller" ? "sen ödersin" : "satıcı öder"}`;
  return `${amount} farkı biz öderiz`;
};

/**
 * The listing a seller wants in exchange. The difference is listing price − our price offer, shown only once there
 * is a price offer and only while the listing is on sale.
 */
export const TradeSummary = ({
  trade,
  live,
  quotedPrice,
  audience,
}: {
  trade: OfferTrade;
  live: TradeListing | null;
  quotedPrice: number | null;
  audience: "seller" | "admin";
}) => {
  const info = tradeInfo(trade, live, quotedPrice);
  const exists = live !== null && live.status !== "yok";
  const href = audience === "seller" ? `/ilan/?id=${encodeURIComponent(trade.listingId)}` : `/yonetim/ilan/?id=${encodeURIComponent(trade.listingId)}`;
  return (
    <section aria-labelledby={`takas-${audience}`} className="rounded-xl border border-line p-4 sm:p-5">
      <h2 id={`takas-${audience}`} className="flex items-center gap-2 font-display text-base font-bold">
        <ArrowLeftRight className="size-4 text-muted" aria-hidden />
        Takas
      </h2>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        {exists ? (
          <Link href={href} className="min-w-0 font-semibold underline-offset-4 hover:underline">
            {info.title}
          </Link>
        ) : (
          <p className="min-w-0 font-semibold text-subtle">{info.title}</p>
        )}
        <p className="text-sm text-muted">
          İlan fiyatı: <span className="font-display font-bold tabular-nums text-fg">{formatPrice(info.price)}</span>
        </p>
      </div>
      {!info.available ? (
        <Notice tone="warn" className="mt-4">
          Takas istenen ilan artık satışta değil.
        </Notice>
      ) : info.difference === null ? (
        <p className="mt-3 text-sm text-muted">Fark, fiyat teklifimiz hazır olunca görünür.</p>
      ) : (
        <div className="mt-3 rounded-lg bg-surface px-4 py-3">
          <p className="text-xs text-subtle">Fark (ilan fiyatı − fiyat teklifimiz)</p>
          <p className="mt-0.5 font-display text-lg font-bold tabular-nums">{differenceText(info.difference, audience)}</p>
        </div>
      )}
    </section>
  );
};
