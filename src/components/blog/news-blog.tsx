"use client";

import { ArrowRight, Newspaper } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { apiGet, errorText, serverMode } from "@/lib/api";
import { blogCategories, type BlogCategory, type PostSummary } from "@/lib/blog";
import { newsTags, type NewsSummary, type NewsTag } from "@/lib/news";
import { FEED_PREVIEW, feedQuery, feedTabs, newestFirst, parseFeedQuery, type FeedState, type FeedTab } from "@/lib/news-blog";
import { NewsCard } from "../news/news-card";
import { cn } from "../ui/cn";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { PostCard } from "./post-card";

type Loaded = { news: NewsSummary[]; posts: PostSummary[]; failed: string | null };

/** Both lists at once; if one of them cannot be read the other is still shown, with a note. */
const load = async (): Promise<Loaded> => {
  const [news, posts] = await Promise.allSettled([apiGet<{ news: NewsSummary[] }>("news/list"), apiGet<{ posts: PostSummary[] }>("blog/list")]);
  if (news.status === "rejected" && posts.status === "rejected") throw news.reason;
  return {
    news: news.status === "fulfilled" ? news.value.news : [],
    posts: posts.status === "fulfilled" ? posts.value.posts : [],
    failed: news.status === "rejected" ? errorText(news.reason) : posts.status === "rejected" ? errorText(posts.reason) : null,
  };
};

const Chips = <T extends string>({ label, values, active, names, onPick }: { label: string; values: T[]; active: T | null; names: Record<T, string>; onPick: (value: T | null) => void }) => (
  <div role="group" aria-label={label} className="-mx-4 mt-6 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
    {[null, ...values].map((value) => (
      <button
        key={value ?? "tumu"}
        type="button"
        aria-pressed={active === value}
        onClick={() => onPick(value)}
        className={cn(
          "inline-flex h-9 shrink-0 items-center rounded-full border px-4 text-sm font-medium transition-colors duration-150",
          active === value ? "border-fg bg-fg text-canvas" : "border-line text-muted hover:border-line-strong hover:text-fg",
        )}
      >
        {value === null ? "Tümü" : names[value]}
      </button>
    ))}
  </div>
);

const Grid = ({ children }: { children: ReactNode }) => <div className="mt-8 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;

const Lead = ({ children }: { children: ReactNode }) => <div className="mt-8 border-b border-line pb-10 sm:pb-12">{children}</div>;

const Section = ({ title, more, onMore, children }: { title: string; more: string; onMore: (() => void) | null; children: ReactNode }) => (
  <section className="mt-12 sm:mt-14">
    <div className="flex items-end justify-between gap-4">
      <h2 className="font-display text-xl font-bold tracking-tight sm:text-2xl">{title}</h2>
      {onMore && (
        <button type="button" onClick={onMore} className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-fg">
          {more}
          <ArrowRight className="size-4" aria-hidden />
        </button>
      )}
    </div>
    <Grid>{children}</Grid>
  </section>
);

/**
 * Kurozen News&Blog: KurozenNews and the blog on one page. Tümü shows the newest item large, then the latest news and
 * the latest posts; Haberler and Blog list everything with their own topics. The tab and topic live in the address.
 */
export const NewsBlog = () => {
  const router = useRouter();
  const params = useSearchParams();
  const state = parseFeedQuery(`?${params.toString()}`);
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!serverMode) return;
    let live = true;
    load()
      .then((loaded) => live && setData(loaded))
      .catch((caught) => live && setError(errorText(caught)));
    return () => {
      live = false;
    };
  }, []);

  // A new tab is a step the back button returns from; a topic only refines the current one.
  const go = (next: FeedState, step: boolean) => {
    const href = `/blog/${feedQuery(next)}`;
    if (step) router.push(href, { scroll: false });
    else router.replace(href, { scroll: false });
  };
  const openTab = (tab: FeedTab) => go({ tab, etiket: null, kategori: null }, true);

  if (!serverMode) {
    return (
      <EmptyState icon={Newspaper} title="News&Blog canlı sitede" className="mt-10">
        Haberler ve yazılar kurozen.tr üzerindeki sunucuda tutulur; bu demo sürümde gösterilmez.
      </EmptyState>
    );
  }
  if (error) return <Notice tone="danger" className="mt-10">{error}</Notice>;
  if (!data) return <div className="mt-10"><LoadingBlock label="Yükleniyor" /></div>;

  const { news, posts } = data;
  const counts: Record<FeedTab, number> = { tumu: news.length + posts.length, haberler: news.length, blog: posts.length };

  return (
    <div className="mt-8 sm:mt-10">
      <div role="group" aria-label="Bölüm" className="flex gap-6 border-b border-line">
        {(Object.keys(feedTabs) as FeedTab[]).map((tab) => (
          <button
            key={tab}
            type="button"
            aria-pressed={state.tab === tab}
            onClick={() => openTab(tab)}
            className={cn(
              "-mb-px inline-flex h-11 items-center gap-2 border-b-2 text-sm font-semibold transition-colors duration-150",
              state.tab === tab ? "border-fg text-fg" : "border-transparent text-muted hover:text-fg",
            )}
          >
            {feedTabs[tab]}
            {counts[tab] > 0 && <span className="text-xs font-medium tabular-nums text-subtle">{counts[tab]}</span>}
          </button>
        ))}
      </div>
      {data.failed && <Notice tone="warn" className="mt-6">{data.failed}</Notice>}
      {state.tab === "tumu" && <AllTab news={news} posts={posts} openTab={openTab} />}
      {state.tab === "haberler" && <NewsTab news={news} active={state.etiket} pick={(etiket) => go({ ...state, etiket }, false)} />}
      {state.tab === "blog" && <BlogTab posts={posts} active={state.kategori} pick={(kategori) => go({ ...state, kategori }, false)} />}
    </div>
  );
};

const AllTab = ({ news, posts, openTab }: { news: NewsSummary[]; posts: PostSummary[]; openTab: (tab: FeedTab) => void }) => {
  const [lead] = newestFirst(news, posts);
  if (!lead) {
    return (
      <EmptyState icon={Newspaper} title="İlk yazılar yolda" className="mt-10">
        Donanım haberleri ve rehberler çok yakında burada.
      </EmptyState>
    );
  }
  const restNews = news.filter((item) => lead.kind !== "news" || item.id !== lead.item.id);
  const restPosts = posts.filter((item) => lead.kind !== "post" || item.id !== lead.item.id);
  return (
    <>
      <Lead>{lead.kind === "news" ? <NewsCard news={lead.item} featured badge="Haber" /> : <PostCard post={lead.item} featured badge="Blog" />}</Lead>
      {restNews.length > 0 && (
        <Section title="Son Haberler" more="Tüm haberler" onMore={restNews.length > FEED_PREVIEW ? () => openTab("haberler") : null}>
          {restNews.slice(0, FEED_PREVIEW).map((item) => (
            <NewsCard key={item.id} news={item} />
          ))}
        </Section>
      )}
      {restPosts.length > 0 && (
        <Section title="Blog Yazıları" more="Tüm yazılar" onMore={restPosts.length > FEED_PREVIEW ? () => openTab("blog") : null}>
          {restPosts.slice(0, FEED_PREVIEW).map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </Section>
      )}
    </>
  );
};

const NewsTab = ({ news, active, pick }: { news: NewsSummary[]; active: NewsTag | null; pick: (tag: NewsTag | null) => void }) => {
  if (news.length === 0) {
    return (
      <EmptyState icon={Newspaper} title="İlk haberler yolda" className="mt-10">
        Donanım dünyasından haberler çok yakında burada.
      </EmptyState>
    );
  }
  const used = (Object.keys(newsTags) as NewsTag[]).filter((tag) => news.some((item) => item.tags.includes(tag)));
  const current = active !== null && used.includes(active) ? active : null;
  const [lead, ...rest] = current === null ? news : news.filter((item) => item.tags.includes(current));
  return (
    <>
      {used.length > 1 && <Chips label="Konu" values={used} active={current} names={newsTags} onPick={pick} />}
      {lead && <Lead><NewsCard news={lead} featured /></Lead>}
      {rest.length > 0 && (
        <Grid>
          {rest.map((item) => (
            <NewsCard key={item.id} news={item} />
          ))}
        </Grid>
      )}
    </>
  );
};

const BlogTab = ({ posts, active, pick }: { posts: PostSummary[]; active: BlogCategory | null; pick: (category: BlogCategory | null) => void }) => {
  if (posts.length === 0) {
    return (
      <EmptyState icon={Newspaper} title="İlk yazılar yolda" className="mt-10">
        Rehberler ve donanım yazıları çok yakında burada.
      </EmptyState>
    );
  }
  const used = (Object.keys(blogCategories) as BlogCategory[]).filter((category) => posts.some((post) => post.category === category));
  const current = active !== null && used.includes(active) ? active : null;
  const [lead, ...rest] = current === null ? posts : posts.filter((post) => post.category === current);
  return (
    <>
      {used.length > 1 && <Chips label="Kategori" values={used} active={current} names={blogCategories} onPick={pick} />}
      {lead && <Lead><PostCard post={lead} featured /></Lead>}
      {rest.length > 0 && (
        <Grid>
          {rest.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </Grid>
      )}
    </>
  );
};
