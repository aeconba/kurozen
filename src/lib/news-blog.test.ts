import { describe, expect, it } from "vitest";
import type { PostSummary } from "./blog";
import type { NewsSummary } from "./news";
import { feedQuery, newestFirst, parseFeedQuery } from "./news-blog";

const news = (publishedAt: string, id = `n-${publishedAt}`): NewsSummary => ({
  id,
  slug: id,
  title: "Haber",
  summary: "Özet",
  tags: ["ram"],
  brands: [],
  sources: [],
  publishedAt,
  image: null,
  likes: 0,
  comments: 0,
});

const post = (publishedAt: string | null, createdAt = "2026-01-01T00:00:00Z"): PostSummary => ({
  id: `p-${publishedAt}`,
  slug: "yazi-1",
  title: "Yazı",
  excerpt: "",
  category: "rehber",
  cover: null,
  createdAt,
  updatedAt: createdAt,
  publishedAt,
  readMinutes: 3,
  likes: 0,
  comments: 0,
});

describe("parseFeedQuery", () => {
  it("reads the tab and the news tag", () => {
    expect(parseFeedQuery("?tur=haberler&etiket=ram")).toEqual({ tab: "haberler", etiket: "ram", kategori: null });
  });

  it("reads the blog tab and its category", () => {
    expect(parseFeedQuery("?tur=blog&kategori=rehber")).toEqual({ tab: "blog", etiket: null, kategori: "rehber" });
  });

  it("falls back to Tümü and drops unknown filters", () => {
    expect(parseFeedQuery("?tur=xyz&etiket=bogus")).toEqual({ tab: "tumu", etiket: null, kategori: null });
    expect(parseFeedQuery("")).toEqual({ tab: "tumu", etiket: null, kategori: null });
  });

  it("keeps a filter only on its own tab", () => {
    expect(parseFeedQuery("?tur=blog&etiket=ram")).toEqual({ tab: "blog", etiket: null, kategori: null });
    expect(parseFeedQuery("?tur=haberler&kategori=rehber")).toEqual({ tab: "haberler", etiket: null, kategori: null });
  });

  it("opens the news tab for an old /haberler/?etiket= link", () => {
    expect(parseFeedQuery("?etiket=ekran-karti")).toEqual({ tab: "haberler", etiket: "ekran-karti", kategori: null });
  });
});

describe("feedQuery", () => {
  it("is empty for Tümü", () => {
    expect(feedQuery({ tab: "tumu", etiket: null, kategori: null })).toBe("");
  });

  it("writes the tab and its filter", () => {
    expect(feedQuery({ tab: "haberler", etiket: "ram", kategori: null })).toBe("?tur=haberler&etiket=ram");
    expect(feedQuery({ tab: "blog", etiket: null, kategori: "rehber" })).toBe("?tur=blog&kategori=rehber");
    expect(feedQuery({ tab: "blog", etiket: null, kategori: null })).toBe("?tur=blog");
  });

  it("round-trips with parseFeedQuery", () => {
    const state = { tab: "haberler", etiket: "monitor", kategori: null } as const;
    expect(parseFeedQuery(feedQuery(state))).toEqual(state);
  });
});

describe("newestFirst", () => {
  it("mixes news and posts by date, newest first", () => {
    const feed = newestFirst([news("2026-12-31T10:00:00Z"), news("2026-12-29T10:00:00Z")], [post("2026-12-31T11:00:00Z"), post("2026-12-30T00:00:00Z")]);
    expect(feed.map((entry) => entry.kind)).toEqual(["post", "news", "post", "news"]);
  });

  it("uses createdAt for a post without publishedAt", () => {
    const feed = newestFirst([news("2026-06-01T00:00:00Z")], [post(null, "2026-07-01T00:00:00Z")]);
    expect(feed[0]?.kind).toBe("post");
  });
});
