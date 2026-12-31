"use client";

import { Rss } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { apiGet, errorText, serverMode } from "@/lib/api";
import { newsTags, type NewsSummary, type NewsTag } from "@/lib/news";
import { cn } from "../ui/cn";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { NewsCard } from "./news-card";

type Filter = NewsTag | "tumu";

/** KurozenNews: the newest item large, the rest in a grid, filtered by tag (?etiket= opens a tag). */
export const NewsList = () => {
  const params = useSearchParams();
  const [news, setNews] = useState<NewsSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const asked = params.get("etiket") ?? "";
  const [filter, setFilter] = useState<Filter>(Object.hasOwn(newsTags, asked) ? (asked as NewsTag) : "tumu");

  useEffect(() => {
    if (!serverMode) return;
    let live = true;
    apiGet<{ news: NewsSummary[] }>("news/list")
      .then((data) => live && setNews(data.news))
      .catch((caught) => live && setError(errorText(caught)));
    return () => {
      live = false;
    };
  }, []);

  if (!serverMode) {
    return (
      <EmptyState icon={Rss} title="Haberler canlı sitede" className="mt-10">
        KurozenNews haberleri kurozen.tr üzerindeki sunucuda tutulur; bu demo sürümde gösterilmez.
      </EmptyState>
    );
  }
  if (error) return <Notice tone="danger" className="mt-10">{error}</Notice>;
  if (!news) return <div className="mt-10"><LoadingBlock label="Haberler yükleniyor" /></div>;
  if (news.length === 0) {
    return (
      <EmptyState icon={Rss} title="İlk haberler yolda" className="mt-10">
        Donanım dünyasından haberler çok yakında burada.
      </EmptyState>
    );
  }

  const used = (Object.keys(newsTags) as NewsTag[]).filter((tag) => news.some((item) => item.tags.includes(tag)));
  const active = filter !== "tumu" && used.includes(filter) ? filter : "tumu";
  const shown = active === "tumu" ? news : news.filter((item) => item.tags.includes(active));
  const [lead, ...rest] = shown;

  return (
    <div className="mt-8 sm:mt-10">
      {used.length > 1 && (
        <div role="group" aria-label="Konu" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
          {(["tumu", ...used] as Filter[]).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={active === value}
              onClick={() => setFilter(value)}
              className={cn(
                "inline-flex h-9 shrink-0 items-center rounded-full border px-4 text-sm font-medium transition-colors duration-150",
                active === value ? "border-fg bg-fg text-canvas" : "border-line text-muted hover:border-line-strong hover:text-fg",
              )}
            >
              {value === "tumu" ? "Tümü" : newsTags[value]}
            </button>
          ))}
        </div>
      )}
      {lead && (
        <div className="mt-6 border-b border-line pb-10 sm:mt-8 sm:pb-12">
          <NewsCard news={lead} featured />
        </div>
      )}
      {rest.length > 0 && (
        <div className="mt-10 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((item) => (
            <NewsCard key={item.id} news={item} />
          ))}
        </div>
      )}
    </div>
  );
};
