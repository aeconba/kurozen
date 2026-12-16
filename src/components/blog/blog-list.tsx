"use client";

import { Newspaper } from "lucide-react";
import { useEffect, useState } from "react";
import { apiGet, errorText, serverMode } from "@/lib/api";
import { blogCategories, type BlogCategory, type PostSummary } from "@/lib/blog";
import { cn } from "../ui/cn";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { PostCard } from "./post-card";

type Filter = BlogCategory | "tumu";

/** The blog: the newest post large, the rest in a grid, filtered by category. */
export const BlogList = () => {
  const [posts, setPosts] = useState<PostSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("tumu");

  useEffect(() => {
    if (!serverMode) return;
    let live = true;
    apiGet<{ posts: PostSummary[] }>("blog/list")
      .then((data) => live && setPosts(data.posts))
      .catch((caught) => live && setError(errorText(caught)));
    return () => {
      live = false;
    };
  }, []);

  if (!serverMode) {
    return (
      <EmptyState icon={Newspaper} title="Blog canlı sitede" className="mt-10">
        Yazılar kurozen.tr üzerindeki sunucuda tutulur; bu demo sürümde gösterilmez.
      </EmptyState>
    );
  }
  if (error) return <Notice tone="danger" className="mt-10">{error}</Notice>;
  if (!posts) return <div className="mt-10"><LoadingBlock label="Yazılar yükleniyor" /></div>;
  if (posts.length === 0) {
    return (
      <EmptyState icon={Newspaper} title="İlk yazılar yolda" className="mt-10">
        Rehberler ve donanım yazıları çok yakında burada.
      </EmptyState>
    );
  }

  const used = Object.keys(blogCategories).filter((category) => posts.some((post) => post.category === category)) as BlogCategory[];
  const shown = filter === "tumu" ? posts : posts.filter((post) => post.category === filter);
  const [lead, ...rest] = shown;

  return (
    <div className="mt-8 sm:mt-10">
      {used.length > 1 && (
        <div role="group" aria-label="Kategori" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
          {(["tumu", ...used] as Filter[]).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={cn(
                "inline-flex h-9 shrink-0 items-center rounded-full border px-4 text-sm font-medium transition-colors duration-150",
                filter === value ? "border-fg bg-fg text-canvas" : "border-line text-muted hover:border-line-strong hover:text-fg",
              )}
            >
              {value === "tumu" ? "Tümü" : blogCategories[value]}
            </button>
          ))}
        </div>
      )}
      {lead && (
        <div className="mt-6 border-b border-line pb-10 sm:mt-8 sm:pb-12">
          <PostCard post={lead} featured />
        </div>
      )}
      {rest.length > 0 && (
        <div className="mt-10 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      )}
    </div>
  );
};
