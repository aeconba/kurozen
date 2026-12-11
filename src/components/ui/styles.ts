import { cn } from "./cn";

export const inputClass = (invalid?: boolean, className?: string) =>
  cn(
    "w-full rounded-md border bg-canvas px-3.5 py-2.5 text-[15px] text-fg placeholder:text-subtle transition-colors duration-150",
    "focus:border-fg focus:outline-none focus-visible:outline-none focus:ring-2 focus:ring-fg/15",
    invalid ? "border-danger" : "border-line-strong hover:border-subtle",
    className,
  );
