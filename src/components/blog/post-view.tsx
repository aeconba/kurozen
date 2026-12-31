"use client";

import { ArrowLeft, Link2, MessageCircle, Newspaper } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, apiGet, errorText, serverMode } from "@/lib/api";
import { type BlogComment, type Post, type PostSummary, type Reaction } from "@/lib/blog";
import { useSession } from "@/lib/client-store";
import { formatDate } from "@/lib/labels";
import { whatsappShare } from "@/lib/site-config";
import { PhotoView } from "../photo";
import { ButtonLink } from "../ui/button";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { useServerConfig } from "@/lib/server-config";
import { Comments, ReactionBar } from "./engagement";
import { NewsletterSwitch } from "./newsletter-switch";
import { PostBody } from "./post-body";
import { PostCard, PostMeta } from "./post-card";

type PostData = { post: Post & { readMinutes: number }; likes: number; mine: Reaction | null; comments: BlogComment[] };

/** /blog/<slug>/ (served by the host) or /blog/yazi/?s=<slug>. */
const useSlug = () => {
  const pathname = usePathname();
  const params = useSearchParams();
  const fromPath = /^\/blog\/([a-z0-9-]{1,80})\/?$/.exec(pathname)?.[1];
  return fromPath && fromPath !== "yazi" ? fromPath : (params.get("s") ?? "");
};

export const ShareRow = ({ title, url }: { title: string; url: string }) => {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      <a
        href={whatsappShare(`${title} ${url}`)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex h-10 items-center gap-2 rounded-lg border border-line px-3.5 text-sm font-medium hover:border-line-strong"
      >
        <MessageCircle className="size-4" aria-hidden />
        WhatsApp&apos;ta Paylaş
      </a>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(url).then(() => setCopied(true));
        }}
        className="inline-flex h-10 items-center gap-2 rounded-lg border border-line px-3.5 text-sm font-medium hover:border-line-strong"
      >
        <Link2 className="size-4" aria-hidden />
        {copied ? "Bağlantı Kopyalandı" : "Bağlantıyı Kopyala"}
      </button>
    </div>
  );
};

export const PostView = () => {
  const slug = useSlug();
  const pathname = usePathname();
  const [data, setData] = useState<PostData | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [related, setRelated] = useState<PostSummary[]>([]);
  const { session } = useSession();
  const config = useServerConfig();

  useEffect(() => {
    if (!serverMode || !slug) return;
    let live = true;
    apiGet<PostData>("blog/post", { slug })
      .then((found) => {
        if (!live) return;
        setData(found);
        document.title = `${found.post.title} · Kurozen Gear`;
      })
      .catch((caught) => {
        if (!live) return;
        if (caught instanceof ApiError && caught.status === 404) setMissing(true);
        else setError(errorText(caught));
      });
    apiGet<{ posts: PostSummary[] }>("blog/list")
      .then((list) => live && setRelated(list.posts.filter((post) => post.slug !== slug)))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [slug]);

  if (!serverMode) {
    return (
      <EmptyState icon={Newspaper} title="Blog canlı sitede" className="mt-16">
        Yazılar kurozen.tr üzerindeki sunucuda tutulur; bu demo sürümde gösterilmez.
      </EmptyState>
    );
  }
  if (!slug || missing) {
    return (
      <EmptyState icon={Newspaper} title="Yazı bulunamadı" className="mt-16" action={<ButtonLink href="/blog/?tur=blog">Tüm Yazılar</ButtonLink>}>
        Bu yazı kaldırılmış ya da adresi değişmiş olabilir.
      </EmptyState>
    );
  }
  if (error) return <Notice tone="danger" className="mt-16">{error}</Notice>;
  if (!data) return <div className="mt-16"><LoadingBlock label="Yazı yükleniyor" rows={6} /></div>;

  const { post } = data;
  const url = `https://kurozen.tr/blog/${post.slug}/`;
  const sameCategory = related.filter((item) => item.category === post.category);
  const more = [...sameCategory, ...related.filter((item) => item.category !== post.category)].slice(0, 3);

  return (
    <article className="pb-16">
      <div className="mx-auto max-w-3xl pt-8 sm:pt-14">
        <Link href="/blog/?tur=blog" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-fg">
          <ArrowLeft className="size-4" aria-hidden />
          News&amp;Blog
        </Link>
        <PostMeta post={post} className="mt-6" />
        <h1 className="mt-4 font-display text-[2rem] font-bold leading-[1.15] tracking-tight sm:text-5xl">{post.title}</h1>
        {post.excerpt && <p className="mt-5 text-lg leading-relaxed text-muted sm:text-xl">{post.excerpt}</p>}
        <p className="mt-6 text-sm text-muted">
          Yazan: <span className="font-semibold text-fg">Kurozen Gear</span>
          {post.updatedAt && post.publishedAt && post.updatedAt.slice(0, 10) > post.publishedAt.slice(0, 10) && (
            <> · Güncellendi: {formatDate(post.updatedAt)}</>
          )}
        </p>
      </div>

      {post.cover && (
        <div className="mx-auto mt-10 max-w-5xl">
          <PhotoView photo={post.cover} alt={post.cover.alt} sizes="aspect-[16/9]" className="rounded-2xl border border-line" />
        </div>
      )}

      <div className="mx-auto mt-10 max-w-3xl sm:mt-12">
        <PostBody source={post.body} />

        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-y border-line py-6">
          <ReactionBar
            kind="post"
            targetId={post.id}
            likes={data.likes}
            mine={data.mine}
            here={pathname}
            onChange={(likes, mine) => setData((current) => (current ? { ...current, likes, mine } : current))}
          />
          <ShareRow title={post.title} url={url} />
        </div>

        <Comments
          kind="post"
          targetId={post.id}
          comments={data.comments}
          here={pathname}
          onSent={(comment) => setData((current) => (current ? { ...current, comments: [...current.comments, comment] } : current))}
        />
        {session && config?.mail === true && (
          <div className="mt-12">
            <NewsletterSwitch session={session} compact />
          </div>
        )}
      </div>

      {more.length > 0 && (
        <section aria-labelledby="diger-yazilar" className="mt-20 border-t border-line pt-12">
          <h2 id="diger-yazilar" className="font-display text-2xl font-bold tracking-tight">Diğer Yazılar</h2>
          <div className="mt-8 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {more.map((item) => (
              <PostCard key={item.id} post={item} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
};
