import type { ReactNode } from "react";
import { Mark } from "./brand";
import { cn } from "./ui/cn";
import { titleCase } from "@/lib/title-case";

export const Container = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className={cn("mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8", className)}>{children}</div>
);

export const SectionHeader = ({
  eyebrow,
  title,
  children,
  action,
  id,
}: {
  eyebrow?: string;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  id?: string;
}) => (
  <div className="flex flex-col gap-6 border-t border-line pt-6 md:flex-row md:items-end md:justify-between">
    <div className="max-w-2xl">
      {eyebrow && <p className="eyebrow mb-4">{eyebrow}</p>}
      <h2 id={id} className="font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
        {titleCase(title)}
      </h2>
      {children && <div className="mt-4 text-base leading-relaxed text-muted">{children}</div>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

export const PageHeader = ({
  title,
  children,
  className,
}: {
  title: string;
  children?: ReactNode;
  className?: string;
}) => (
  <div className={cn("relative isolate overflow-hidden border-b border-line pb-6 pt-8 sm:pb-8 sm:pt-16", className)}>
    {/* The eagle, faded far back: a quiet brand mark behind every page title. Decorative only. */}
    <span aria-hidden className="pointer-events-none absolute -bottom-6 -right-4 -z-10 select-none opacity-[0.045] sm:-bottom-10 dark:opacity-[0.055]">
      <Mark className="h-32 sm:h-56" />
    </span>
    <h1 className="font-display text-[1.75rem] font-bold leading-tight tracking-tight text-balance sm:text-5xl">{titleCase(title)}</h1>
    {children && <div className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted text-pretty sm:mt-4 sm:text-lg">{children}</div>}
  </div>
);
