"use client";

import { ArrowLeft, ExternalLink, Rss } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, apiGet, errorText, serverMode } from "@/lib/api";
import type { BlogComment, Reaction } from "@/lib/blog";
import { newsTagLabel, sourceHost, type NewsItem, type NewsSummary } from "@/lib/news";
import { Comments, ReactionBar } from "../blog/engagement";
import { ShareRow } from "../blog/post-view";
import { PostBody } from "../blog/post-body";
import { ButtonLink } from "../ui/button";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { NewsCard, NewsMeta } from "./news-card";
import { NewsCover } from "./news-cover";

/** /haberler/<slug>/ (served by the host) or /haberler/yazi/?s=<slug>. */
const useSlug = () => {
  const pathname = usePathname();
  const params = useSearchParams();
  const fromPath = /^\/haberler\/([a-z0-9-]{1,80})\/?$/.exec(pathname)?.[1];
  return fromPath && fromPath !== "yazi" ? fromPath : (params.get("s") ?? "");
};

type NewsData = { news: NewsItem; likes: number; mine: Reaction | null; comments: BlogComment[] };

export const NewsView = () => {
  const slug = useSlug();
  const pathname = usePathname();
  const [data, setData] = useState<NewsData | null>(null);
  const [others, setOthers] = useState<NewsSummary[]>([]);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!serverMode || !slug) return;
    let live = true;
    apiGet<NewsData>("news/post", { slug })
      .then((found) => {
        if (!live) return;
        setData(found);
        document.title = `${found.news.title} · Kurozen Gear`;
      })
      .catch((caught) => {
        if (!live) return;
        if (caught instanceof ApiError && caught.status === 404) setMissing(true);
        else setError(errorText(caught));
      });
    apiGet<{ news: NewsSummary[] }>("news/list")
      .then((list) => live && setOthers(list.news.filter((item) => item.slug !== slug)))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [slug]);

  if (!serverMode) {
    return (
      <EmptyState icon={Rss} title="Haberler canlı sitede" className="mt-16" action={<ButtonLink href="/">Ana Sayfaya Dön</ButtonLink>}>
        KurozenNews haberleri kurozen.tr üzerindeki sunucuda tutulur; bu demo sürümde gösterilmez.
      </EmptyState>
    );
  }
  if (!slug || missing) {
    return (
      <EmptyState icon={Rss} title="Haber bulunamadı" className="mt-16" action={<ButtonLink href="/blog/?tur=haberler">Tüm Haberler</ButtonLink>}>
        Bu haber kaldırılmış ya da adresi değişmiş olabilir.
      </EmptyState>
    );
  }
  if (error) return <Notice tone="danger" className="mt-16">{error}</Notice>;
  if (!data) return <div className="mt-16"><LoadingBlock label="Haber yükleniyor" rows={6} /></div>;

  const { news } = data;

  const url = `https://kurozen.tr/haberler/${news.slug}/`;
  const sameTag = others.filter((item) => item.tags.some((tag) => news.tags.includes(tag)));
  const more = [...sameTag, ...others.filter((item) => !sameTag.includes(item))].slice(0, 3);

  return (
    <article className="pb-16">
      <div className="mx-auto max-w-3xl pt-8 sm:pt-14">
        <Link href="/blog/?tur=haberler" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-fg">
          <ArrowLeft className="size-4" aria-hidden />
          News&amp;Blog
        </Link>
        <NewsMeta news={news} className="mt-6" />
        <h1 className="mt-4 font-display text-[2rem] font-bold leading-[1.15] tracking-tight text-balance sm:text-5xl">{news.title}</h1>
        <p className="mt-5 text-lg leading-relaxed text-muted text-pretty sm:text-xl">{news.summary}</p>
      </div>

      <figure className="mx-auto mt-10 max-w-5xl">
        <NewsCover news={news} size="page" className="rounded-2xl" />
        {news.image && <figcaption className="mt-2 text-right text-xs text-muted">Görsel: {news.image.credit}</figcaption>}
      </figure>

      <div className="mx-auto mt-10 max-w-3xl sm:mt-12">
        <PostBody source={news.body} />

        <section aria-labelledby="bu-ne-demek" className="mt-12 rounded-2xl border border-line bg-raised p-6 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">Kurozen yorumu</p>
          <h2 id="bu-ne-demek" className="mt-2 font-display text-xl font-bold tracking-tight sm:text-2xl">Bu Ne Demek?</h2>
          <PostBody source={news.meaning} className="mt-3 text-base sm:text-[17px]" />
        </section>

        <section aria-labelledby="kaynaklar" className="mt-10">
          <h2 id="kaynaklar" className="font-display text-lg font-bold tracking-tight">Kaynaklar</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {news.sources.map((source) => (
              <li key={source.url}>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="inline-flex items-center gap-1.5 text-[15px] font-medium text-fg underline decoration-line-strong underline-offset-4 hover:decoration-fg"
                >
                  {source.name}
                  <ExternalLink className="size-3.5 text-muted" aria-hidden />
                </a>
                {sourceHost(source.url) && <span className="ml-2 text-sm text-subtle">{sourceHost(source.url)}</span>}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-subtle">Kaynaklardaki bilgilerden yapay zekâ yardımıyla Türkçe özetlendi; ayrıntı için kaynağa bak.</p>
        </section>

        <div className="mt-10 flex flex-wrap gap-2">
          {news.tags.map((tag) => (
            <Link
              key={tag}
              href={`/blog/?tur=haberler&etiket=${tag}`}
              className="inline-flex h-8 items-center rounded-full border border-line px-3 text-xs font-medium text-muted hover:border-line-strong hover:text-fg"
            >
              {newsTagLabel(tag)}
            </Link>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-y border-line py-6">
          <ReactionBar
            kind="news"
            targetId={news.id}
            likes={data.likes}
            mine={data.mine}
            here={pathname}
            onChange={(likes, mine) => setData((current) => (current ? { ...current, likes, mine } : current))}
          />
          <ShareRow title={news.title} url={url} />
        </div>

        <Comments
          kind="news"
          targetId={news.id}
          comments={data.comments}
          here={pathname}
          onSent={(comment) => setData((current) => (current ? { ...current, comments: [...current.comments, comment] } : current))}
        />

        <div className="mt-10 flex flex-col gap-4 rounded-2xl border border-line p-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[15px] text-muted">İkinci el donanım arıyorsan ya da sistemini satmak istiyorsan buradayız.</p>
          <div className="flex shrink-0 flex-wrap gap-2">
            <ButtonLink href="/ilanlar/" size="sm">İlanlara Göz At</ButtonLink>
            <ButtonLink href="/sistemini-sat/" size="sm" variant="secondary">Sistemini Sat</ButtonLink>
          </div>
        </div>
      </div>

      {more.length > 0 && (
        <section aria-labelledby="diger-haberler" className="mt-20 border-t border-line pt-12">
          <h2 id="diger-haberler" className="font-display text-2xl font-bold tracking-tight">Diğer Haberler</h2>
          <div className="mt-8 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {more.map((item) => (
              <NewsCard key={item.id} news={item} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
};
