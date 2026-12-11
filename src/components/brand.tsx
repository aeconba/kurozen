import { cn } from "./ui/cn";
import { withBase } from "@/lib/base-path";

/* eslint-disable @next/next/no-img-element -- static export, the mark is a pre-sized WebP file */

type Tone = "auto" | "white" | "black";

/**
 * The supplied eagle mark, unchanged apart from trimming the empty margin.
 * Black artwork in light theme, white artwork in dark theme.
 */
export const Mark = ({ className, alt = "", tone = "auto" }: { className?: string; alt?: string; tone?: Tone }) => {
  const props = { alt, width: 640, height: 515 };
  if (tone !== "auto") {
    return <img src={withBase(`/brand/mark-${tone}.webp`)} {...props} className={cn("w-auto shrink-0", className)} />;
  }
  // Lazy so the browser only downloads the variant shown for the current theme.
  return (
    <>
      <img loading="lazy" src={withBase("/brand/mark-black.webp")} {...props} className={cn("w-auto shrink-0 dark:hidden", className)} />
      <img loading="lazy" src={withBase("/brand/mark-white.webp")} {...props} className={cn("hidden w-auto shrink-0 dark:block", className)} />
    </>
  );
};

const sizes = {
  sm: { mark: "h-6", text: "text-[13px]", gap: "gap-2" },
  md: { mark: "h-8", text: "text-[15px]", gap: "gap-2.5" },
  lg: { mark: "h-10", text: "text-lg", gap: "gap-3" },
  xl: { mark: "h-14", text: "text-2xl", gap: "gap-4" },
} as const;

/**
 * Site logo: the eagle mark with the name set in Montserrat beside it,
 * "KUROZEN" heavy and "GEAR" light, with the wide tracking of the supplied artwork.
 */
export const Logo = ({
  size = "md",
  className,
  label = "Kurozen Gear",
  tone = "auto",
}: {
  size?: keyof typeof sizes;
  className?: string;
  /** Accessible name; pass "" when a surrounding link already names it. */
  label?: string;
  /** "auto" follows the theme; "white"/"black" force one artwork (e.g. on an always-dark panel). */
  tone?: Tone;
}) => {
  const s = sizes[size];
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      className={cn(
        "inline-flex shrink-0 items-center",
        s.gap,
        tone === "white" && "text-white",
        tone === "black" && "text-black",
        className,
      )}
    >
      <Mark tone={tone} className={s.mark} />
      <span className={cn("whitespace-nowrap font-display uppercase leading-none tracking-[0.2em]", s.text)}>
        <span className="font-extrabold">Kurozen</span>
        <span className="ml-[0.45em] font-light">Gear</span>
      </span>
    </span>
  );
};
