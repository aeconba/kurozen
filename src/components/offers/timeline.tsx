import { formatDateTime, formatPrice, offerStatusLabel } from "@/lib/labels";
import type { OfferEvent } from "@/lib/types";
import { cn } from "../ui/cn";

const eventTitle = (event: OfferEvent, audience: "satici" | "yonetici") => {
  if (event.kind === "olusturuldu") return "Teklif gönderildi";
  if (event.kind === "kullanici-yaniti") return "Yanıtın gönderildi";
  if (event.kind === "satici-karari") {
    const accepted = event.status === "kabul-edildi";
    if (audience === "satici") return accepted ? "Fiyat teklifini kabul ettin" : "Fiyat teklifini reddettin";
    return accepted ? "Satıcı fiyat teklifini kabul etti" : "Satıcı fiyat teklifini reddetti";
  }
  return `Durum: ${event.status ? offerStatusLabel[event.status] : "güncellendi"}`;
};

export const Timeline = ({ events, audience }: { events: OfferEvent[]; audience: "satici" | "yonetici" }) => (
  <ol className="relative flex flex-col gap-6 border-l border-line-strong pl-6">
    {[...events].reverse().map((event, index) => (
      <li key={event.id} className="relative">
        <span
          aria-hidden
          className={cn(
            "absolute -left-[29.5px] top-1.5 size-2.5 rounded-full border-2 border-canvas",
            index === 0 ? "bg-fg ring-4 ring-fg/15" : "bg-line-strong",
          )}
        />
        <p className="text-xs text-subtle">{formatDateTime(event.at)}</p>
        <p className="mt-0.5 text-sm font-semibold">
          {event.kind === "dahili-not" ? "Dahili not" : eventTitle(event, audience)}
          {event.price !== undefined && <span className="font-normal tabular-nums text-muted"> · {formatPrice(event.price)}</span>}
          {audience === "yonetici" && event.kind === "kullanici-yaniti" && " (satıcı)"}
        </p>
        {event.message && <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-muted">{event.message}</p>}
        {audience === "yonetici" && event.note && (
          <p className="mt-1.5 whitespace-pre-line rounded-md bg-raised px-3 py-2 text-sm text-muted">
            <span className="font-semibold text-fg">Dahili: </span>
            {event.note}
          </p>
        )}
        {event.photos && event.photos.length > 0 && <p className="mt-1 text-xs text-subtle">{event.photos.length} fotoğraf eklendi</p>}
      </li>
    ))}
  </ol>
);
