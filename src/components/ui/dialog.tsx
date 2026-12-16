"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { IconButton } from "./button";
import { cn } from "./cn";
import { titleCase } from "@/lib/title-case";

type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  size?: "sm" | "md" | "lg";
  /** Pinned under the scrolling body (e.g. "Show results"). */
  footer?: ReactNode;
};

/**
 * Native <dialog>: the browser traps focus, closes on Escape and returns
 * focus to the element that opened it. On phones it opens as a sheet from the bottom edge.
 */
export const Dialog = ({ open, onClose, title, description, children, size = "md", footer }: DialogProps) => {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className={cn(
        "kz-sheet mx-0 mb-0 mt-auto max-h-none w-full max-w-none rounded-t-2xl border-t border-line bg-canvas p-0 text-fg shadow-2xl",
        "sm:m-auto sm:w-[calc(100%-2rem)] sm:rounded-xl sm:border",
        size === "sm" && "sm:max-w-md",
        size === "md" && "sm:max-w-xl",
        size === "lg" && "sm:max-w-3xl",
      )}
    >
      {open && (
        <div className="flex max-h-[92dvh] flex-col sm:max-h-[85dvh]">
          <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line-strong sm:hidden" />
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-3 sm:px-6 sm:py-4">
            <div>
              <h2 id={titleId} className="font-display text-lg font-bold">
                {titleCase(title)}
              </h2>
              {description && <p className="mt-1 text-sm text-muted">{description}</p>}
            </div>
            <IconButton label="Kapat" onClick={onClose} className="-mr-2 shrink-0">
              <X className="size-5" aria-hidden />
            </IconButton>
          </div>
          <div className={cn("overflow-y-auto overscroll-contain px-5 py-5 sm:px-6", !footer && "pb-[max(1.25rem,env(safe-area-inset-bottom))]")}>
            {children}
          </div>
          {footer && (
            <div className="border-t border-line bg-canvas px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-4">{footer}</div>
          )}
        </div>
      )}
    </dialog>
  );
};
