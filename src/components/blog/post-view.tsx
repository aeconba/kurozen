"use client";

import { ArrowLeft, Heart, Link2, MessageCircle, Newspaper } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ApiError, apiGet, apiPost, errorText, serverMode } from "@/lib/api";
import { POST_LIMITS, type BlogComment, type Post, type PostSummary } from "@/lib/blog";
import { useSession } from "@/lib/client-store";
import { formatDate } from "@/lib/labels";
import { whatsappShare } from "@/lib/site-config";
import { PhotoView } from "../photo";
import { Button, ButtonLink } from "../ui/button";
import { cn } from "../ui/cn";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { useServerConfig } from "@/lib/server-config";
import { NewsletterSwitch } from "./newsletter-switch";
import { PostBody } from "./post-body";
import { PostCard, PostMeta } from "./post-card";

type PostData = { post: Post & { readMinutes: number }; likes: number; liked: boolean; comments: BlogComment[] };

/** /blog/<slug>/ (served by the host) or /blog/yazi/?s=<slug>. */
const useSlug = () => {
  const pathname = usePathname();
  const params = useSearchParams();
  const fromPath = /^\/blog\/([a-z0-9-]{1,80})\/?$/.exec(pathname)?.[1];
  return fromPath && fromPath !== "yazi" ? fromPath : (params.get("s") ?? "");
};

const LikeButton = ({ postId, likes, liked, onChange, here }: { postId: string; likes: number; liked: boolean; onChange: (likes: number, liked: boolean) => void; here: string }) => {
  const { session } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toggle = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await apiPost<{ likes: number; liked: boolean }>("blog/like", { postId });
      onChange(result.likes, result.liked);
    } catch (caught) {
      setError(caught instanceof ApiError && caught.status === 401 ? "Beğenmek için giriş yapmalısın." : errorText(caught));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col items-start gap-2">
      {session ? (
        <Button variant={liked ? "primary" : "secondary"} onClick={toggle} disabled={busy} aria-pressed={liked}>
          <Heart className={cn("size-4", liked && "fill-current")} aria-hidden />
          {liked ? "Beğendin" : "Beğen"}
          <span className="tabular-nums">· {likes}</span>
        </Button>
      ) : (
        <ButtonLink href={`/giris/?sonra=${encodeURIComponent(here)}`} variant="secondary">
          <Heart className="size-4" aria-hidden />
          Beğenmek için giriş yap
          <span className="tabular-nums">· {likes}</span>
        </ButtonLink>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
};

const CommentForm = ({ postId, onSent, here }: { postId: string; onSent: (comment: BlogComment) => void; here: string }) => {
  const { session } = useSession();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (!session) {
    return (
      <div className="rounded-xl border border-dashed border-line-strong p-6 text-center">
        <p className="text-sm text-muted">Yorum yazmak için Kurozen hesabınla giriş yap.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <ButtonLink href={`/giris/?sonra=${encodeURIComponent(here)}`}>Giriş Yap</ButtonLink>
          <ButtonLink href={`/kayit/?sonra=${encodeURIComponent(here)}`} variant="secondary">Hesap Oluştur</ButtonLink>
        </div>
      </div>
    );
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (text.trim().length < POST_LIMITS.commentMin) {
      setError("Yorumun en az 3 karakter olmalı.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await apiPost<{ comment: BlogComment }>("blog/comment", { postId, text: text.trim() });
      onSent(result.comment);
      setText("");
      setSent(true);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label htmlFor="yorum" className="text-sm font-semibold">
        Yorumun <span className="font-normal text-muted">({session.name} olarak)</span>
      </label>
      <textarea
        id="yorum"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setSent(false);
          setError(null);
        }}
        maxLength={POST_LIMITS.comment}
        rows={4}
        className="w-full rounded-lg border border-line bg-canvas px-3.5 py-3 text-[15px] leading-relaxed outline-none transition-colors focus:border-fg"
        placeholder="Düşünceni, sorunu ya da deneyimini yaz"
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-subtle">Yorumlar onaylandıktan sonra yayınlanır. {text.length}/{POST_LIMITS.comment}</p>
        <Button type="submit" disabled={busy}>
          {busy ? "Gönderiliyor…" : "Yorumu Gönder"}
        </Button>
      </div>
      {error && <Notice tone="danger" live>{error}</Notice>}
      {sent && <Notice tone="ok" live>Yorumun alındı. Onaylandığında herkes görebilecek.</Notice>}
    </form>
  );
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
  const published = data.comments.filter((comment) => comment.status === "yayinda");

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
          <LikeButton
            postId={post.id}
            likes={data.likes}
            liked={data.liked}
            here={pathname}
            onChange={(likes, liked) => setData((current) => (current ? { ...current, likes, liked } : current))}
          />
          <ShareRow title={post.title} url={url} />
        </div>

        <section aria-labelledby="yorumlar" className="mt-12">
          <h2 id="yorumlar" className="font-display text-2xl font-bold tracking-tight">
            Yorumlar <span className="text-muted tabular-nums">({published.length})</span>
          </h2>
          {data.comments.length > 0 ? (
            <ul className="mt-6 flex flex-col divide-y divide-line">
              {data.comments.map((comment) => (
                <li key={comment.id} className="py-5">
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="flex size-8 items-center justify-center rounded-full bg-raised font-display text-xs font-bold" aria-hidden>
                      {comment.name.charAt(0)}
                    </span>
                    <span className="font-semibold">{comment.name}</span>
                    <span className="text-subtle">· {formatDate(comment.createdAt)}</span>
                    {comment.status === "bekliyor" && (
                      <span className="rounded-full border border-line-strong px-2 py-0.5 text-xs text-muted">Onay bekliyor</span>
                    )}
                  </p>
                  <p className="mt-2 whitespace-pre-line pl-10 text-[15px] leading-relaxed">{comment.text}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted">Henüz yorum yok. İlk yorumu sen yaz.</p>
          )}
          <div className="mt-8">
            <CommentForm
              postId={post.id}
              here={pathname}
              onSent={(comment) => setData((current) => (current ? { ...current, comments: [...current.comments, comment] } : current))}
            />
          </div>
        </section>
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
