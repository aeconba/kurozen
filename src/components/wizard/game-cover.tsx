import { withBase } from "@/lib/base-path";
import { coverFor } from "@/lib/game-covers";
import type { Game } from "@/lib/pc-wizard";
import { cn } from "../ui/cn";
import { PhotoView } from "../photo";

/**
 * Fills its parent with the game's cover: the panel's upload, else the built-in store art, else a plain card with the
 * game's short mark. Give the parent the aspect ratio (616/353) and a background.
 */
export const GameCoverImage = ({
  game,
  uploads,
  alt = "",
  imgClassName,
  showGenre = false,
  sizes = "(min-width: 640px) 240px, 45vw",
}: {
  game: Pick<Game, "key" | "mark" | "genre">;
  uploads: Record<string, string>;
  alt?: string;
  imgClassName?: string;
  showGenre?: boolean;
  /** How wide the cover is shown, so the browser can take the half-size copy (public/games/sm) for small cards. */
  sizes?: string;
}) => {
  const cover = coverFor(game.key, uploads);
  const img = cn("h-full w-full object-cover", imgClassName);
  if (cover?.kind === "server") {
    return <PhotoView photo={{ kind: "server", id: cover.id, alt }} alt={alt} sizes="" className="h-full" imgClassName={img} />;
  }
  if (cover?.kind === "static") {
    const small = withBase(cover.src.replace("/games/", "/games/sm/"));
    return (
      <img
        src={withBase(cover.src)}
        srcSet={`${small} 308w, ${withBase(cover.src)} 616w`}
        sizes={sizes}
        alt={alt}
        width={616}
        height={353}
        loading="lazy"
        decoding="async"
        className={img}
      />
    );
  }
  return (
    <span aria-hidden className="flex h-full items-center justify-between gap-2 px-3 text-inverse-fg sm:px-4">
      <span className="font-display text-2xl font-black tracking-tight opacity-90 sm:text-3xl">{game.mark}</span>
      {showGenre && <span className="hidden text-right text-[11px] font-medium tracking-wide uppercase opacity-60 sm:block">{game.genre}</span>}
    </span>
  );
};
