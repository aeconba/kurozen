/**
 * KurozenNews: PC hardware news a scheduled writer sends to the live site (api news/ingest), listed on
 * Kurozen News&Blog (/blog/?tur=haberler) and shown on /haberler/<slug>/. The body is the blog's Markdown subset, drawn with the blog's parser.
 */

export const newsTags = {
  "ekran-karti": "Ekran Kartı",
  islemci: "İşlemci",
  anakart: "Anakart",
  ram: "RAM",
  depolama: "Depolama",
  "guc-kaynagi": "Güç Kaynağı",
  monitor: "Monitör",
  dizustu: "Dizüstü",
  "cevre-birimi": "Çevre Birimi",
  konsol: "Konsol",
  yazilim: "Yazılım",
  genel: "Genel",
} as const;
export type NewsTag = keyof typeof newsTags;

export type NewsSource = { name: string; url: string };

/** The maker's official image for an item (the panel also gets the page it came from). */
export type NewsImage = { id: string; credit: string; width: number; height: number; source?: string };

export type NewsSummary = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  tags: NewsTag[];
  brands: string[];
  sources: NewsSource[];
  publishedAt: string;
  image: NewsImage | null;
  likes: number;
  comments: number;
};

export type NewsItem = Omit<NewsSummary, "likes" | "comments"> & { body: string; meaning: string };

export type NewsStatus = "yayinda" | "gizli";
export type AdminNewsItem = NewsItem & { status: NewsStatus; likes: number; dislikes: number; comments: number };
export type AdminNewsData = {
  news: AdminNewsItem[];
  key: { set: boolean; createdAt: string | null };
  lastIngest: { at: string; created: number; skipped: number } | null;
};

const isNewsTag = (tag: string): tag is NewsTag => Object.hasOwn(newsTags, tag);

export const newsTagLabel = (tag: string) => (isNewsTag(tag) ? newsTags[tag] : newsTags.genel);

/** News pages come from the server, so links to them are plain anchors (the browser loads them in full). */
export const newsPath = (slug: string) => `/haberler/${slug}/`;

/** The big word on a news cover: the first brand, else the tag. */
export const coverBrand = (news: Pick<NewsSummary, "brands" | "tags">) => news.brands[0] ?? newsTagLabel(news.tags[0] ?? "genel");

/** The source's site name for a link ("example.com"), or nothing for an address that cannot be read. */
export const sourceHost = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};
