import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "onInverse" | "onInverseOutline";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 font-display font-semibold tracking-wide whitespace-nowrap rounded-md select-none transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50";

const variants: Record<Variant, string> = {
  primary: "bg-inverse text-inverse-fg hover:bg-inverse/85",
  secondary: "border border-line-strong bg-transparent text-fg hover:border-fg hover:bg-raised",
  ghost: "text-fg hover:bg-raised",
  danger: "bg-danger text-canvas hover:bg-danger/85",
  onInverse: "bg-inverse-fg text-inverse hover:bg-inverse-fg/85",
  onInverseOutline: "border border-inverse-fg/40 text-inverse-fg hover:border-inverse-fg hover:bg-inverse-fg/10",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3 text-xs",
  md: "h-11 px-5 text-sm",
  lg: "h-13 px-7 text-sm",
};

export const buttonClass = (variant: Variant = "primary", size: Size = "md", className?: string) =>
  cn(base, variants[variant], sizes[size], className);

type CommonProps = { variant?: Variant; size?: Size; className?: string; children: ReactNode };

export const Button = ({ variant, size, className, ...props }: CommonProps & ComponentProps<"button">) => (
  <button type="button" className={buttonClass(variant, size, className)} {...props} />
);

export const ButtonLink = ({
  variant,
  size,
  className,
  ...props
}: CommonProps & ComponentProps<typeof Link>) => <Link className={buttonClass(variant, size, className)} {...props} />;

/** For links that leave the site (Instagram etc.). */
export const ButtonAnchor = ({ variant, size, className, ...props }: CommonProps & ComponentProps<"a">) => (
  <a className={buttonClass(variant, size, className)} target="_blank" rel="noopener noreferrer" {...props} />
);

/** Square icon-only button; the label is required and also shown as a tooltip. */
export const IconButton = ({
  label,
  className,
  children,
  ...props
}: { label: string; className?: string; children: ReactNode } & Omit<ComponentProps<"button">, "aria-label">) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={cn(
      "inline-flex size-10 items-center justify-center rounded-md text-fg transition-colors duration-150 hover:bg-raised active:scale-[0.96] disabled:opacity-50",
      className,
    )}
    {...props}
  >
    {children}
  </button>
);
