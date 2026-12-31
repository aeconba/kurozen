import { withBase } from "@/lib/base-path";
import { coverBrand, newsTagLabel, type NewsSummary } from "@/lib/news";
import { serverPhotoSrc } from "@/lib/photos";
import { cn } from "../ui/cn";

const ratio = { thumb: "aspect-[4/3]", card: "aspect-[16/10]", lead: "aspect-[16/9]", page: "aspect-[2/1] sm:aspect-[21/9]" } as const;

/**
 * A news cover. With the maker's official image (sent with the item, from the maker's own site) the photo fills the
 * frame under a dark band that keeps the KurozenNews label readable. Without one it is drawn on the page: black panel,
 * the eagle mark faint in the corner, the tag and the brand in large type. Photos from news sites are never used.
 */
export const NewsCover = ({
  news,
  size = "card",
  className,
}: {
  news: Pick<NewsSummary, "brands" | "tags"> & { image?: NewsSummary["image"] };
  size?: keyof typeof ratio;
  className?: string;
}) => {
  const brand = coverBrand(news);
  const label = (
    <p className="flex items-center gap-[2.5cqw] font-semibold uppercase tracking-[0.22em] text-white/70" style={{ fontSize: size === "thumb" ? "max(8px, 6.5cqw)" : "max(10px, 2.6cqw)" }}>
      <span className="text-white">
        Kurozen<span className="font-light">News</span>
      </span>
      {size !== "thumb" && (
        <>
          <span className="h-px w-[5cqw] bg-white/40" />
          <span>{newsTagLabel(news.tags[0] ?? "genel")}</span>
        </>
      )}
    </p>
  );
  if (news.image) {
    return (
      <div
        aria-hidden
        className={cn("@container relative isolate overflow-hidden rounded-xl border border-line bg-[#0b0b0c] dark:border-white/10", ratio[size], className)}
      >
        <img
          src={serverPhotoSrc(news.image)}
          alt=""
          width={news.image.width}
          height={news.image.height}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
        />
        <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-black/85 via-black/45 to-transparent" />
        <div className="absolute inset-x-0 top-0 p-[6%]">{label}</div>
      </div>
    );
  }
  const scale = size === "thumb" ? 1.25 : 1;
  const fontSize = `${(brand.length > 12 ? 7.5 : brand.length > 7 ? 10 : 13) * scale}cqw`;
  return (
    <div
      aria-hidden
      className={cn(
        "@container relative isolate overflow-hidden rounded-xl border border-line bg-[#0b0b0c] text-white dark:border-white/10 dark:bg-[#131315]",
        ratio[size],
        className,
      )}
    >
      <img
        src={withBase("/brand/mark-white.webp")}
        alt=""
        width={640}
        height={515}
        loading="lazy"
        className="pointer-events-none absolute -bottom-[22%] -right-[10%] w-[64%] max-w-none opacity-[0.07] transition-transform duration-500 group-hover:scale-[1.03]"
      />
      <div className="absolute inset-0 flex flex-col justify-between p-[6%]">
        {label}
        <p lang="en" className="break-words font-display font-extrabold uppercase leading-[0.95] tracking-tight" style={{ fontSize }}>
          {brand}
        </p>
      </div>
    </div>
  );
};
