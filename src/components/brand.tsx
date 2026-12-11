import { cn } from "./ui/cn";
import { withBase } from "@/lib/base-path";

/* eslint-disable @next/next/no-img-element -- static export, logos are pre-sized WebP files */

type LogoKind = "horizontal" | "stacked" | "mark";

const sizes: Record<LogoKind, { width: number; height: number }> = {
  horizontal: { width: 900, height: 194 },
  stacked: { width: 800, height: 794 },
  mark: { width: 640, height: 515 },
};

/**
 * The supplied logo files, unchanged apart from trimming the empty margin.
 * Black artwork in light theme, white artwork in dark theme.
 */
export const Logo = ({
  kind = "horizontal",
  className,
  alt = "Kurozen Gear",
  tone = "auto",
}: {
  kind?: LogoKind;
  className?: string;
  alt?: string;
  /** "auto" follows the theme; "white"/"black" force one artwork (e.g. on an inverse panel). */
  tone?: "auto" | "white" | "black";
}) => {
  const { width, height } = sizes[kind];
  const file = kind === "horizontal" ? "logo-horizontal" : kind === "stacked" ? "logo-stacked" : "mark";
  if (tone !== "auto") {
    return <img src={withBase(`/brand/${file}-${tone}.webp`)} alt={alt} width={width} height={height} className={cn("w-auto", className)} />;
  }
  // Lazy so the browser only downloads the variant that is actually displayed for the current theme.
  return (
    <>
      <img loading="lazy" src={withBase(`/brand/${file}-black.webp`)} alt={alt} width={width} height={height} className={cn("w-auto dark:hidden", className)} />
      <img loading="lazy" src={withBase(`/brand/${file}-white.webp`)} alt={alt} width={width} height={height} className={cn("hidden w-auto dark:block", className)} />
    </>
  );
};
