import { blogCategories, type BlogCategory, type PostSummary } from "./blog";
import { newsTags, type NewsSummary, type NewsTag } from "./news";

/**
 * Kurozen News&Blog (/blog/): KurozenNews and the blog on one page. The tab and its topic live in the address
 * (?tur=haberler&etiket=ram, ?tur=blog&kategori=rehber), so a filtered view can be shared and the back button works.
 */

export type FeedTab = "tumu" | "haberler" | "blog";
export type FeedState = { tab: FeedTab; etiket: NewsTag | null; kategori: BlogCategory | null };
export type FeedItem = { kind: "news"; item: NewsSummary } | { kind: "post"; item: PostSummary };

export const feedTabs: Record<FeedTab, string> = { tumu: "Tümü", haberler: "Haberler", blog: "Blog" };

/** How many of each kind the Tümü tab shows before its "Tüm haberler" / "Tüm yazılar" button. */
export const FEED_PREVIEW = 6;

const isNewsTag = (value: string | null): value is NewsTag => value !== null && Object.hasOwn(newsTags, value);
const isBlogCategory = (value: string | null): value is BlogCategory => value !== null && Object.hasOwn(blogCategories, value);

/** Reads the page's state from the address; a filter counts only on its own tab. */
export const parseFeedQuery = (search: string): FeedState => {
  const params = new URLSearchParams(search);
  const asked = params.get("tur");
  const etiket = params.get("etiket");
  const kategori = params.get("kategori");
  // An old /haberler/?etiket=... link arrives without a tab: it means the news tab.
  const tab: FeedTab = asked === "haberler" || asked === "blog" ? asked : asked === null && isNewsTag(etiket) ? "haberler" : "tumu";
  return {
    tab,
    etiket: tab === "haberler" && isNewsTag(etiket) ? etiket : null,
    kategori: tab === "blog" && isBlogCategory(kategori) ? kategori : null,
  };
};

/** The address query for a state ("" for Tümü). */
export const feedQuery = (state: FeedState): string => {
  if (state.tab === "tumu") return "";
  const params = new URLSearchParams({ tur: state.tab });
  if (state.tab === "haberler" && state.etiket) params.set("etiket", state.etiket);
  if (state.tab === "blog" && state.kategori) params.set("kategori", state.kategori);
  return `?${params.toString()}`;
};

const when = (entry: FeedItem) => (entry.kind === "news" ? entry.item.publishedAt : (entry.item.publishedAt ?? entry.item.createdAt));

/** News and posts in one list, newest first. */
export const newestFirst = (news: NewsSummary[], posts: PostSummary[]): FeedItem[] =>
  [...news.map((item): FeedItem => ({ kind: "news", item })), ...posts.map((item): FeedItem => ({ kind: "post", item }))].sort((a, b) =>
    when(b).localeCompare(when(a)),
  );
