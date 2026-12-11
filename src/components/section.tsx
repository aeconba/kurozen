import type { ReactNode } from "react";
import { cn } from "./ui/cn";

export const Container = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className={cn("mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8", className)}>{children}</div>
);

export const SectionHeader = ({
  index,
  eyebrow,
  title,
  children,
  action,
  id,
}: {
  index?: string;
  eyebrow: string;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  id?: string;
}) => (
  <div className="flex flex-col gap-6 border-t border-line pt-6 md:flex-row md:items-end md:justify-between">
    <div className="max-w-2xl">
      <p className="eyebrow">
        {index && <span className="text-fg tabular-nums">{index}</span>}
        {index && <span aria-hidden> — </span>}
        {eyebrow}
      </p>
      <h2 id={id} className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
        {title}
      </h2>
      {children && <div className="mt-4 text-base leading-relaxed text-muted">{children}</div>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

export const PageHeader = ({
  eyebrow,
  title,
  children,
  className,
}: {
  eyebrow: string;
  title: string;
  children?: ReactNode;
  className?: string;
}) => (
  <div className={cn("border-b border-line pb-8 pt-12 sm:pt-16", className)}>
    <p className="eyebrow">{eyebrow}</p>
    <h1 className="mt-3 font-display text-3xl font-bold leading-tight tracking-tight sm:text-5xl">{title}</h1>
    {children && <div className="mt-4 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">{children}</div>}
  </div>
);
