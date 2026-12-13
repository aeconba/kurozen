"use client";

import { priceDrop } from "@/lib/domain";
import { formatPrice } from "@/lib/labels";
import type { Listing } from "@/lib/types";
import { Badge } from "../ui/badge";
import { cn } from "../ui/cn";

/** Only from a real price change saved on the listing; shown for PRICE_DROP_DAYS. */
export const PriceDropBadge = ({ listing, className }: { listing: Listing; className?: string }) =>
  priceDrop(listing, new Date()) ? (
    <Badge tone="ok" className={className}>
      Fiyatı düştü
    </Badge>
  ) : null;

/** The struck-through price before the drop, next to the current one. */
export const PreviousPrice = ({ listing, className }: { listing: Listing; className?: string }) => {
  const drop = priceDrop(listing, new Date());
  if (!drop) return null;
  return (
    <s className={cn("font-normal tabular-nums text-subtle decoration-1", className)}>
      <span className="sr-only">Önceki fiyat: </span>
      {formatPrice(drop.from)}
    </s>
  );
};
