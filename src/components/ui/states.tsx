import type { LucideIcon } from "lucide-react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import type { ReactNode } from "react";
import { site } from "@/lib/site-config";
import { cn } from "./cn";
import { titleCase } from "@/lib/title-case";

export const EmptyState = ({
  icon: Icon,
  title,
  children,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) => (
  <div className={cn("flex flex-col items-center rounded-xl border border-dashed border-line-strong px-6 py-14 text-center", className)}>
    <Icon className="size-8 text-subtle" strokeWidth={1.5} aria-hidden />
    <h2 className="mt-4 font-display text-lg font-bold">{titleCase(title)}</h2>
    {children && <div className="mt-2 max-w-md text-sm text-muted">{children}</div>}
    {action && <div className="mt-6">{action}</div>}
  </div>
);

export const Skeleton = ({ className }: { className?: string }) => (
  <div aria-hidden className={cn("animate-pulse rounded-md bg-raised", className)} />
);

export const LoadingBlock = ({ label = "Yükleniyor", rows = 3 }: { label?: string; rows?: number }) => (
  <div role="status" aria-live="polite" className="flex flex-col gap-3">
    <span className="sr-only">{label}…</span>
    {Array.from({ length: rows }, (_, index) => (
      <Skeleton key={index} className="h-24 w-full" />
    ))}
  </div>
);

type NoticeTone = "info" | "ok" | "warn" | "danger";

const noticeStyles: Record<NoticeTone, { box: string; icon: LucideIcon }> = {
  info: { box: "border-line bg-surface text-fg", icon: Info },
  ok: { box: "border-transparent bg-ok-soft text-ok", icon: CheckCircle2 },
  warn: { box: "border-transparent bg-warn-soft text-warn", icon: AlertTriangle },
  danger: { box: "border-transparent bg-danger-soft text-danger", icon: AlertTriangle },
};

export const Notice = ({
  tone = "info",
  title,
  children,
  className,
  live,
}: {
  tone?: NoticeTone;
  title?: string;
  children?: ReactNode;
  className?: string;
  live?: boolean;
}) => {
  const { box, icon: Icon } = noticeStyles[tone];
  return (
    <div
      role={live ? (tone === "danger" ? "alert" : "status") : undefined}
      className={cn("flex gap-3 rounded-lg border px-4 py-3 text-sm", box, className)}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title && "mt-0.5", "leading-relaxed opacity-90")}>{children}</div>}
      </div>
    </div>
  );
};

/** Shows a business detail, or a clearly marked placeholder when it isn't known yet. */
export const Placeholder = ({ value, label }: { value: string | null; label: string }) =>
  value ? <>{value}</> : <span className="placeholder-token">[{label}]</span>;

export const BusinessField = ({ field, label }: { field: keyof typeof site.business; label: string }) => (
  <Placeholder value={site.business[field]} label={label} />
);
