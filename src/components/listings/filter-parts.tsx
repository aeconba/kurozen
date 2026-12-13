"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "../ui/cn";

/** One block of the listings filter panel: a titled fieldset, so its controls are announced as a group. */
export const Section = ({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) => {
  // The legend sits in a row with the action, so the group is named through the id rather than legend placement.
  const titleId = useId();
  return (
    <fieldset aria-labelledby={titleId} className="min-w-0 border-t border-line pt-5 first:border-t-0 first:pt-0">
      <div className="flex items-center justify-between gap-3">
        <legend id={titleId} className="eyebrow float-left">
          {title}
        </legend>
        {action}
      </div>
      <div className="clear-both mt-3">{children}</div>
    </fieldset>
  );
};

export const Check = ({
  checked,
  indeterminate = false,
  onChange,
  count,
  children,
  className,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: (checked: boolean) => void;
  count?: number;
  children: ReactNode;
  className?: string;
}) => {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  const empty = count === 0 && !checked;
  return (
    <label
      className={cn(
        "flex min-h-11 min-w-0 cursor-pointer items-center gap-3 rounded-md px-1 text-sm transition-colors hover:bg-surface sm:min-h-9",
        empty ? "text-subtle" : "text-fg",
        className,
      )}
    >
      <input
        ref={ref}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-[18px] shrink-0 cursor-pointer accent-[var(--fg)]"
      />
      <span className="flex min-w-0 flex-1 items-center gap-2">{children}</span>
      {count !== undefined && <span className="shrink-0 text-xs tabular-nums text-subtle">{count}</span>}
    </label>
  );
};
