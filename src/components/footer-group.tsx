"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { cn } from "./ui/cn";

/**
 * A footer link group. On phones it folds into a row you tap to open, so the footer is a few lines instead of a
 * long column of links; from the sm breakpoint up the links are always shown. The links stay in the page either
 * way, so search engines still find them.
 */
export const FooterGroup = ({
  title,
  children,
  className,
  listClassName,
}: {
  title: string;
  children: ReactNode;
  className?: string;
  listClassName?: string;
}) => {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <nav aria-label={title} className={cn("border-b border-line sm:border-0", className)}>
      <h2 className="eyebrow">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((value) => !value)}
          className="flex w-full items-center justify-between py-4 text-left sm:hidden"
        >
          {title}
          <ChevronDown
            className={cn("size-4 text-subtle transition-transform duration-200", open && "rotate-180")}
            aria-hidden
          />
        </button>
        <span className="max-sm:hidden">{title}</span>
      </h2>
      <ul
        id={id}
        className={cn("gap-3 text-sm sm:mt-4 sm:flex", open ? "flex pb-5" : "hidden", listClassName ?? "flex-col")}
      >
        {children}
      </ul>
    </nav>
  );
};
