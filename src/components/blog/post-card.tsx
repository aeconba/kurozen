import { Clock, Heart, MessageCircle, Newspaper } from "lucide-react";
import { blogCategories, postPath, type PostSummary } from "@/lib/blog";
import { formatDate } from "@/lib/labels";
import { PhotoView } from "../photo";
import { cn } from "../ui/cn";

const CoverFallback = () => (
  <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-raised to-surface">
    <Newspaper className="size-10 text-subtle" strokeWidth={1.25} aria-hidden />
  </div>
);

export const PostMeta = ({ post, className }: { post: Pick<PostSummary, "category" | "publishedAt" | "createdAt" | "readMinutes">; className?: string }) => (
  <p className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted", className)}>
    <span className="font-semibold uppercase tracking-[0.14em] text-fg">{blogCategories[post.category]}</span>
    <span aria-hidden className="text-subtle">·</span>
    <time dateTime={post.publishedAt ?? post.createdAt}>{formatDate(post.publishedAt ?? post.createdAt)}</time>
    <span aria-hidden className="text-subtle">·</span>
    <span className="inline-flex items-center gap-1">
      <Clock className="size-3.5" aria-hidden />
      {post.readMinutes} dk okuma
    </span>
  </p>
);

/**
 * A post in the blog list. Post links are plain anchors: /blog/<slug>/ pages come from the server, so the
 * browser loads them in full instead of looking for a prebuilt route.
 */
export const PostCard = ({ post, featured = false }: { post: PostSummary; featured?: boolean }) => (
  <article className={cn("group relative flex flex-col", featured && "lg:grid lg:grid-cols-[1.35fr_1fr] lg:items-center lg:gap-10")}>
    <PhotoView
      photo={post.cover ?? undefined}
      alt=""
      sizes={featured ? "aspect-[16/9]" : "aspect-[16/10]"}
      className="rounded-xl border border-line transition-[border-color] duration-200 group-hover:border-line-strong"
      imgClassName="transition-transform duration-500 group-hover:scale-[1.02]"
      fallback={<CoverFallback />}
    />
    <div className={cn("mt-4 flex flex-col", featured && "lg:mt-0")}>
      <PostMeta post={post} />
      <h3 className={cn("mt-3 font-display font-bold leading-snug tracking-tight", featured ? "text-2xl sm:text-3xl" : "text-lg")}>
        <a href={postPath(post.slug)} className="after:absolute after:inset-0 hover:underline hover:decoration-2 hover:underline-offset-4">
          {post.title}
        </a>
      </h3>
      {post.excerpt && <p className={cn("mt-2 leading-relaxed text-muted", featured ? "text-base" : "line-clamp-3 text-sm")}>{post.excerpt}</p>}
      {(post.likes > 0 || post.comments > 0) && (
        <p className="mt-3 flex gap-4 text-xs text-muted">
          {post.likes > 0 && (
            <span className="inline-flex items-center gap-1">
              <Heart className="size-3.5" aria-hidden />
              {post.likes} beğeni
            </span>
          )}
          {post.comments > 0 && (
            <span className="inline-flex items-center gap-1">
              <MessageCircle className="size-3.5" aria-hidden />
              {post.comments} yorum
            </span>
          )}
        </p>
      )}
    </div>
  </article>
);
