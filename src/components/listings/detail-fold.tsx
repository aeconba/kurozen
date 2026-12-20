"use client";

import { ChevronDown, type LucideIcon } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

type Props = {
  /** Anchor for links such as `#sorular`; opening the page at that address opens the section. */
  id: string;
  title: ReactNode;
  icon?: LucideIcon;
  defaultOpen?: boolean;
  children: ReactNode;
};

/** One collapsible section of the listing page; the page stacks them in a single column. */
export const DetailFold = ({ id, title, icon: Icon, defaultOpen = false, children }: Props) => {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const openFromHash = () => {
      const fold = ref.current;
      if (!fold || window.location.hash !== `#${id}`) return;
      fold.open = true;
      fold.scrollIntoView({ block: "start" });
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
  }, [id]);

  return (
    <details ref={ref} open={defaultOpen} className="group/fold scroll-mt-24 border-b border-line" data-fold={id}>
      <summary className="flex cursor-pointer list-none items-center gap-3 py-5 [&::-webkit-details-marker]:hidden">
        {Icon && <Icon className="size-5 shrink-0 text-muted" aria-hidden />}
        <h2 id={id} className="min-w-0 flex-1 font-display text-lg font-bold tracking-tight">
          {title}
        </h2>
        <ChevronDown className="size-5 shrink-0 text-muted transition-transform duration-200 group-open/fold:rotate-180 motion-reduce:transition-none" aria-hidden />
      </summary>
      <div className="pb-6">{children}</div>
    </details>
  );
};
