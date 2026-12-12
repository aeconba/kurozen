"use client";

import { BadgeCheck, Check, Copy, MessageCircle, Phone } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { elapsed, isStale, timeAgo } from "@/lib/admin";
import { formatDateTime } from "@/lib/labels";
import { formatTrPhone, phoneHref } from "@/lib/validation";
import { cn } from "../ui/cn";
import { useToast } from "../ui/toast";

/** Current time, refreshed every minute so "3 dk önce" style labels stay true while the page is open. */
export const useNow = () => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
};

/** Relative time with the exact date in a tooltip and the machine-readable value for assistive tech. */
export const RelativeTime = ({
  iso,
  mode = "ago",
  className,
}: {
  iso: string;
  mode?: "ago" | "waiting";
  className?: string;
}) => {
  const now = useNow();
  const late = mode === "waiting" && isStale(iso, now);
  return (
    <time
      dateTime={iso}
      title={formatDateTime(iso)}
      className={cn("tabular-nums", late && "font-semibold text-warn", className)}
    >
      {mode === "ago" ? timeAgo(iso, now) : elapsed(iso, now)}
    </time>
  );
};

/** Segmented filter with counts. Each option is a toggle button so the current filter is announced. */
export const FilterTabs = <T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ value: T; label: string; count?: number }>;
  value: T;
  onChange: (value: T) => void;
}) => (
  <div role="group" aria-label={label} className="-mx-1 overflow-x-auto px-1 pb-1">
    <div className="inline-flex gap-1 rounded-lg border border-line bg-surface p-1">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value || "tumu"}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex h-8 shrink-0 items-center gap-2 rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors",
              active ? "bg-canvas text-fg shadow-sm ring-1 ring-line" : "text-muted hover:text-fg",
            )}
          >
            {option.label}
            {option.count !== undefined && (
              <span
                className={cn(
                  "rounded px-1.5 text-xs tabular-nums",
                  active ? "bg-inverse text-inverse-fg" : "bg-raised text-subtle",
                )}
              >
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  </div>
);

const whatsappHref = (phone: string) => `https://wa.me/${phone.startsWith("+") ? phone.slice(1) : `90${phone}`}`;

/** Call, WhatsApp and copy for a customer's number. */
export const ContactActions = ({
  phone,
  name,
  compact = false,
  verified = false,
}: {
  phone: string;
  name: string;
  compact?: boolean;
  /** The number was confirmed with an SMS code. */
  verified?: boolean;
}) => {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const pretty = formatTrPhone(phone);
  const chip =
    "inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-xs font-semibold text-fg transition-colors hover:border-line-strong hover:bg-raised";
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {!compact && <span className="text-sm tabular-nums text-muted">{pretty}</span>}
      {verified && (
        <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-ok" title="Numara SMS koduyla doğrulandı">
          <BadgeCheck className="size-3.5" aria-hidden />
          Doğrulandı
        </span>
      )}
      {!compact && !verified && <span className="mr-1" />}
      <a href={phoneHref(phone)} className={chip} aria-label={`${name} kişisini ara: ${pretty}`}>
        <Phone className="size-3.5" aria-hidden />
        Ara
      </a>
      <a
        href={whatsappHref(phone)}
        target="_blank"
        rel="noopener noreferrer"
        className={chip}
        aria-label={`${name} ile WhatsApp'ta yazış (yeni sekme)`}
      >
        <MessageCircle className="size-3.5" aria-hidden />
        WhatsApp
      </a>
      <button
        type="button"
        className={chip}
        aria-label={`${name} numarasını kopyala`}
        onClick={() => {
          void navigator.clipboard?.writeText(pretty).then(
            () => {
              setCopied(true);
              toast("Numara kopyalandı");
              window.setTimeout(() => setCopied(false), 1500);
            },
            () => toast("Kopyalanamadı", "danger"),
          );
        }}
      >
        {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
        Kopyala
      </button>
    </div>
  );
};

export const Kbd = ({ children }: { children: ReactNode }) => (
  <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-line-strong bg-canvas px-1 font-sans text-[11px] font-medium text-muted">
    {children}
  </kbd>
);

export const Panel = ({
  title,
  action,
  children,
  className,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) => (
  <section className={cn("rounded-xl border border-line bg-canvas", className)}>
    {title && (
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <h2 className="font-display text-sm font-bold">{title}</h2>
        {action}
      </div>
    )}
    {children}
  </section>
);
