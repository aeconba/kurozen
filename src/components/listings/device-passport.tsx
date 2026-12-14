"use client";

import { BadgeCheck, ClipboardCheck, Handshake, History, RotateCcw, Tag } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiGet, serverMode } from "@/lib/api";
import { formatDate } from "@/lib/labels";
import { cn } from "../ui/cn";

export type PassportEventType = "listed" | "sold" | "returned" | "acquired" | "inspected";
export type PassportEvent = { type: PassportEventType; at: string; listingId?: string; title?: string };
export type Passport = { serialTail: string | null; warrantyDays: number | null; events: PassportEvent[] };

const eventText: Record<PassportEventType, { label: string; icon: typeof Tag }> = {
  acquired: { label: "Kurozen tarafından alındı", icon: Handshake },
  inspected: { label: "Kurozen kontrolünden geçti", icon: ClipboardCheck },
  listed: { label: "İlana çıktı", icon: Tag },
  sold: { label: "Satıldı", icon: BadgeCheck },
  returned: { label: "Kurozen'e geri döndü", icon: RotateCcw },
};

/** Live site only: the device's history, without anyone's personal data. Nothing on the preview build. */
export const usePassport = (listingId: string) => {
  const [passport, setPassport] = useState<Passport | null>(null);
  useEffect(() => {
    if (!serverMode || !listingId) return;
    let live = true;
    apiGet<Passport>("passport/view", { id: listingId })
      .then((found) => live && setPassport(found))
      .catch(() => live && setPassport(null));
    return () => {
      live = false;
    };
  }, [listingId]);
  return passport;
};

export const SerialTail = ({ tail }: { tail: string }) => (
  <p className="text-sm text-muted">
    Seri numarasının son 4 hanesi:{" "}
    <span className="font-mono font-semibold tracking-wider text-fg">
      <span aria-hidden>••••</span>
      {tail}
    </span>
  </p>
);

export const PassportTimeline = ({ passport, currentId, className }: { passport: Passport; currentId: string; className?: string }) => (
  <ol className={cn("relative flex flex-col gap-4 border-l border-line pl-6", className)}>
    {passport.events.map((event, index) => {
      const { label, icon: Icon } = eventText[event.type];
      const earlier = event.listingId && event.listingId !== currentId;
      return (
        <li key={`${event.type}-${event.at}-${index}`} className="relative text-sm">
          <span className="absolute -left-[33px] top-0 flex size-5 items-center justify-center rounded-full border border-line bg-canvas">
            <Icon className="size-3" aria-hidden />
          </span>
          <p className="font-semibold">{label}</p>
          <p className="text-muted">
            <time dateTime={event.at}>{formatDate(event.at)}</time>
            {earlier && (
              <>
                {" · "}
                <Link href={`/ilan/?id=${event.listingId}`} className="underline underline-offset-4 hover:text-fg">
                  {event.title || "önceki ilan"}
                </Link>
              </>
            )}
          </p>
        </li>
      );
    })}
  </ol>
);

/** The "device passport" on the listing page: shown when the server knows at least one event. */
export const DevicePassport = ({ listingId }: { listingId: string }) => {
  const passport = usePassport(listingId);
  if (!passport || passport.events.length === 0) return null;
  const cameBack = passport.events.some((event) => event.type === "returned");
  return (
    <section aria-labelledby="cihaz-gecmisi">
      <h2 id="cihaz-gecmisi" className="flex items-center gap-2 font-display text-xl font-bold tracking-tight">
        <History className="size-5" aria-hidden />
        Cihaz geçmişi
      </h2>
      <p className="mt-1 max-w-prose text-sm text-muted">
        Bu cihazın Kurozen&rsquo;deki kaydı. Kişisel bilgi içermez; daha önce bizden satıldıysa o kayıtlar da burada görünür.
      </p>
      {passport.serialTail && (
        <div className="mt-3">
          <SerialTail tail={passport.serialTail} />
        </div>
      )}
      {cameBack && (
        <p className="mt-2 text-sm text-muted">Bu cihaz daha önce Kurozen&rsquo;den satılmış ve tekrar bize dönmüş.</p>
      )}
      <PassportTimeline passport={passport} currentId={listingId} className="ml-2.5 mt-5" />
    </section>
  );
};
