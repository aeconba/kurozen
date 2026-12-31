"use client";

import { ExternalLink, MessageCircle, Newspaper, Plus, ServerOff } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { apiGet, apiPost, errorText, serverMode } from "@/lib/api";
import { blogCategories, postPath, type BlogComment, type Post } from "@/lib/blog";
import { formatDate } from "@/lib/labels";
import { PhotoView } from "../photo";
import { Badge } from "../ui/badge";
import { Button, ButtonLink } from "../ui/button";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { useToast } from "../ui/toast";
import { AdminPageHeader } from "./admin-shell";
import { FilterTabs, RelativeTime } from "./admin-ui";

export type AdminPost = Post & { version: number; readMinutes: number; likes: number; dislikes: number; comments: number };
type Tab = "yazilar" | "yorumlar";
type CommentStatus = BlogComment["status"];

const commentLabel: Record<CommentStatus, string> = { bekliyor: "Onay bekliyor", yayinda: "Yayında", gizli: "Gizli" };
const commentTone = { bekliyor: "warn", yayinda: "ok", gizli: "outline" } as const;

const Comments = ({ onCountChange }: { onCountChange: (pending: number) => void }) => {
  const toast = useToast();
  const [comments, setComments] = useState<BlogComment[]>();
  const [filter, setFilter] = useState<CommentStatus>("bekliyor");
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    apiGet<{ comments: BlogComment[] }>("admin/blog-comments")
      .then(({ comments: found }) => setComments(found))
      .catch((reason) => setError(errorText(reason)));
  }, []);

  const decide = (comment: BlogComment, status: CommentStatus) => {
    setBusy(comment.id);
    apiPost<{ comment: BlogComment }>("admin/blog-comment", { id: comment.id, status })
      .then(({ comment: saved }) => {
        setComments((current) => {
          const next = current?.map((item) => (item.id === saved.id ? { ...item, status: saved.status } : item));
          onCountChange(next?.filter((item) => item.status === "bekliyor").length ?? 0);
          return next;
        });
        toast(status === "yayinda" ? "Yorum yayımlandı" : status === "gizli" ? "Yorum gizlendi" : "Yorum onay bekleyenlere alındı");
      })
      .catch((reason) => setError(errorText(reason)))
      .finally(() => setBusy(undefined));
  };

  if (error) return <Notice tone="danger">{error}</Notice>;
  if (!comments) return <LoadingBlock label="Yorumlar yükleniyor" />;
  const shown = comments.filter((comment) => comment.status === filter);
  return (
    <div className="flex flex-col gap-4">
      <FilterTabs
        label="Yorum durumu"
        value={filter}
        onChange={setFilter}
        options={(["bekliyor", "yayinda", "gizli"] as const).map((status) => ({
          value: status,
          label: commentLabel[status],
          count: comments.filter((comment) => comment.status === status).length,
        }))}
      />
      {shown.length === 0 ? (
        <EmptyState icon={MessageCircle} title="Bu listede yorum yok">
          Giriş yapmış ziyaretçiler yazılara ve haberlere yorum yazabilir. Yorumlar sen onaylayınca sitede görünür.
        </EmptyState>
      ) : (
        shown.map((comment) => (
          <article key={comment.id} className="rounded-xl border border-line bg-canvas p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {comment.name}
                  <Badge tone="outline">{comment.type === "news" ? "Haber" : "Blog"}</Badge>
                </p>
                <p className="mt-1 text-sm text-muted">{comment.title ?? comment.postTitle}</p>
              </div>
              <Badge tone={commentTone[comment.status]}>{commentLabel[comment.status]}</Badge>
            </div>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed">{comment.text}</p>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-subtle">
                <RelativeTime iso={comment.createdAt} />
              </p>
              <div className="flex gap-2">
                {comment.status !== "yayinda" && (
                  <Button size="sm" disabled={busy === comment.id} onClick={() => decide(comment, "yayinda")}>
                    Yayımla
                  </Button>
                )}
                {comment.status !== "gizli" && (
                  <Button size="sm" variant="secondary" disabled={busy === comment.id} onClick={() => decide(comment, "gizli")}>
                    Gizle
                  </Button>
                )}
              </div>
            </div>
          </article>
        ))
      )}
    </div>
  );
};

/** Yönetim → Blog: the posts (drafts first) and the comments waiting for approval. */
export const AdminBlog = () => {
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>(params.get("sekme") === "yorumlar" ? "yorumlar" : "yazilar");
  const [posts, setPosts] = useState<AdminPost[]>();
  const [pending, setPending] = useState(0);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!serverMode) return;
    apiGet<{ posts: AdminPost[]; pendingComments: number }>("admin/posts")
      .then((data) => {
        setPosts(data.posts);
        setPending(data.pendingComments);
      })
      .catch((reason) => setError(errorText(reason)));
  }, []);

  if (!serverMode) {
    return (
      <>
        <AdminPageHeader title="Blog" />
        <EmptyState icon={ServerOff} title="Bu sayfa sunucu gerektirir">
          Blog yazıları kurozen.tr üzerindeki PHP ve MySQL kurulumu ile çalışır.
        </EmptyState>
      </>
    );
  }

  const ordered = [...(posts ?? [])].sort((a, b) => (a.status === b.status ? b.updatedAt.localeCompare(a.updatedAt) : a.status === "taslak" ? -1 : 1));

  return (
    <>
      <AdminPageHeader
        title="Blog"
        description="Yazılarını buradan yaz ve yayımla. Yayımlanan yazılar sitede /blog/ altında ve Google'a gönderilen site haritasında görünür."
        actions={
          <ButtonLink href="/yonetim/blog/yazi/">
            <Plus className="size-4" aria-hidden />
            Yeni Yazı
          </ButtonLink>
        }
      />
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="mb-5">
        <FilterTabs
          label="Blog bölümü"
          value={tab}
          onChange={setTab}
          options={[
            { value: "yazilar", label: "Yazılar", count: posts?.length },
            { value: "yorumlar", label: "Yorumlar", count: pending },
          ]}
        />
      </div>
      {tab === "yorumlar" ? (
        <Comments onCountChange={setPending} />
      ) : !posts ? (
        <LoadingBlock label="Yazılar yükleniyor" />
      ) : ordered.length === 0 ? (
        <EmptyState icon={Newspaper} title="Henüz yazı yok" action={<ButtonLink href="/yonetim/blog/yazi/">İlk Yazını Yaz</ButtonLink>}>
          Rehberler, yeni gelen ürünler, sistem toplama ipuçları… Yazdıkların Google&apos;da bulunmana da yardım eder.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {ordered.map((post) => (
            <li key={post.id} className="flex gap-4 rounded-xl border border-line bg-canvas p-3 sm:p-4">
              <PhotoView
                photo={post.cover ?? undefined}
                alt=""
                sizes="aspect-[4/3]"
                className="w-24 shrink-0 rounded-lg sm:w-36"
                fallback={<div className="absolute inset-0 flex items-center justify-center"><Newspaper className="size-6 text-subtle" aria-hidden /></div>}
              />
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={post.status === "yayinda" ? "ok" : "warn"}>{post.status === "yayinda" ? "Yayında" : "Taslak"}</Badge>
                  <span className="text-xs text-muted">{blogCategories[post.category]} · {post.readMinutes} dk</span>
                </div>
                <Link href={`/yonetim/blog/yazi/?id=${encodeURIComponent(post.id)}`} className="mt-1.5 font-semibold leading-snug hover:underline">
                  {post.title}
                </Link>
                <p className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-xs text-subtle">
                  <span>{post.status === "yayinda" && post.publishedAt ? `Yayın: ${formatDate(post.publishedAt)}` : `Son değişiklik: ${formatDate(post.updatedAt)}`}</span>
                  {post.status === "yayinda" && (
                    <>
                      <span>{post.likes} beğeni</span>
                      <span>{post.dislikes} beğenmeme</span>
                      <span>{post.comments} yorum</span>
                      <a href={postPath(post.slug)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-muted hover:text-fg">
                        Sitede gör
                        <ExternalLink className="size-3" aria-hidden />
                      </a>
                    </>
                  )}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
};
