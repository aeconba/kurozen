import { formatDate } from "@/lib/labels";
import { newsPath, newsTagLabel, sourceHost, type NewsSummary } from "@/lib/news";
import { EngageCounts, KindBadge } from "../blog/post-card";
import { cn } from "../ui/cn";
import { NewsCover } from "./news-cover";

export const NewsMeta = ({ news, className }: { news: Pick<NewsSummary, "tags" | "publishedAt" | "sources">; className?: string }) => {
  const host = news.sources[0] ? sourceHost(news.sources[0].url) : "";
  return (
    <p className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted", className)}>
      <span className="font-semibold uppercase tracking-[0.14em] text-fg">{newsTagLabel(news.tags[0] ?? "genel")}</span>
      <span aria-hidden className="text-subtle">·</span>
      <time dateTime={news.publishedAt}>{formatDate(news.publishedAt)}</time>
      {host && (
        <>
          <span aria-hidden className="text-subtle">·</span>
          <span>Kaynak: {host}</span>
        </>
      )}
    </p>
  );
};

/** A news item in the list; the whole card is the link. */
export const NewsCard = ({ news, featured = false, badge }: { news: NewsSummary; featured?: boolean; badge?: string }) => (
  <article className={cn("group relative flex flex-col", featured && "lg:grid lg:grid-cols-[1.35fr_1fr] lg:items-center lg:gap-10")}>
    <NewsCover news={news} size={featured ? "lead" : "card"} className="transition-[border-color] duration-200 group-hover:border-line-strong" />
    <div className={cn("mt-4 flex flex-col", featured && "lg:mt-0")}>
      {badge && <KindBadge>{badge}</KindBadge>}
      <NewsMeta news={news} />
      <h3 className={cn("mt-3 font-display font-bold leading-snug tracking-tight", featured ? "text-2xl sm:text-3xl" : "text-lg")}>
        <a href={newsPath(news.slug)} className="after:absolute after:inset-0 hover:underline hover:decoration-2 hover:underline-offset-4">
          {news.title}
        </a>
      </h3>
      <p className={cn("mt-2 leading-relaxed text-muted", featured ? "text-base" : "line-clamp-3 text-sm")}>{news.summary}</p>
      <EngageCounts likes={news.likes} comments={news.comments} />
    </div>
  </article>
);
