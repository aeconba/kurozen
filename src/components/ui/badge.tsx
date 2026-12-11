import type { ReactNode } from "react";
import { listingStatusLabel, offerStatusLabel } from "@/lib/labels";
import type { ListingStatus, OfferStatus } from "@/lib/types";
import { cn } from "./cn";

type Tone = "neutral" | "ok" | "warn" | "danger" | "inverse" | "outline";

const tones: Record<Tone, string> = {
  neutral: "bg-raised text-fg",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
  inverse: "bg-inverse text-inverse-fg",
  outline: "border border-line-strong text-muted",
};

export const Badge = ({ tone = "neutral", className, children }: { tone?: Tone; className?: string; children: ReactNode }) => (
  <span
    className={cn(
      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold leading-none whitespace-nowrap",
      tones[tone],
      className,
    )}
  >
    {children}
  </span>
);

const offerTone: Record<OfferStatus, Tone> = {
  inceleniyor: "neutral",
  "bilgi-bekleniyor": "warn",
  "kabul-edildi": "ok",
  reddedildi: "danger",
};

export const OfferStatusBadge = ({ status }: { status: OfferStatus }) => (
  <Badge tone={offerTone[status]}>
    <span aria-hidden className="size-1.5 rounded-full bg-current" />
    {offerStatusLabel[status]}
  </Badge>
);

const listingTone: Record<ListingStatus, Tone> = {
  taslak: "outline",
  yayinda: "ok",
  satildi: "inverse",
  kaldirildi: "neutral",
};

export const ListingStatusBadge = ({ status }: { status: ListingStatus }) => (
  <Badge tone={listingTone[status]}>{listingStatusLabel[status]}</Badge>
);

export const SampleBadge = ({ className }: { className?: string }) => (
  <Badge tone="outline" className={cn("bg-canvas/90", className)}>
    Örnek
  </Badge>
);
