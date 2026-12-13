import { Cpu } from "lucide-react";
import { ButtonLink } from "../ui/button";
import { cn } from "../ui/cn";

/** Points undecided visitors to "Bana sistem topla" (home page and listings). */
export const BuildPromo = ({ title, text, className }: { title: string; text: string; className?: string }) => (
  <div
    className={cn(
      "flex flex-col gap-4 rounded-xl border border-dashed border-line-strong p-5 sm:flex-row sm:items-center sm:justify-between",
      className,
    )}
  >
    <div className="flex gap-3">
      <Cpu className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} aria-hidden />
      <div>
        <p className="font-display font-bold">{title}</p>
        <p className="mt-1 text-sm text-muted">{text}</p>
      </div>
    </div>
    <ButtonLink href="/sistem-topla/" variant="secondary" className="shrink-0">
      Bana sistem topla
    </ButtonLink>
  </div>
);
