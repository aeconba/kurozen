import type { Photo } from "./types";

/**
 * Blog: posts written in the panel, published on /blog/<slug>/. The body is a small Markdown subset that is read
 * into blocks and drawn with React elements: no HTML from the text ever reaches the page.
 */

export const blogCategories = {
  rehber: "Rehber",
  donanim: "Donanım",
  kurozen: "Kurozen",
  haber: "Haberler",
} as const;
export type BlogCategory = keyof typeof blogCategories;
export type PostStatus = "taslak" | "yayinda";

export type Post = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category: BlogCategory;
  cover: Photo | null;
  body: string;
  status: PostStatus;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  version?: number;
};

/** A post in a list: no body, with its counts. */
export type PostSummary = Omit<Post, "body" | "status" | "version"> & { readMinutes: number; likes: number; comments: number };

/** A comment on a blog post (postId) or a news item (newsId). The admin list adds type, title and slug. */
export type BlogComment = {
  id: string;
  postId?: string;
  newsId?: string;
  name: string;
  text: string;
  status: "bekliyor" | "yayinda" | "gizli";
  createdAt: string;
  mine?: boolean;
  type?: "post" | "news";
  title?: string;
  slug?: string;
  postTitle?: string;
};

export type Reaction = "like" | "dislike";

/** What pressing a reaction button sends: pressing the one already chosen takes it back. */
export const nextReaction = (current: Reaction | null, pressed: Reaction): Reaction | "none" => (current === pressed ? "none" : pressed);

export const POST_LIMITS = { title: 120, excerpt: 300, body: 60_000, slug: 80, comment: 1000, commentMin: 3 } as const;

const TURKISH: Record<string, string> = { ç: "c", ğ: "g", ı: "i", i̇: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" };

export const slugify = (text: string): string =>
  text
    .toLocaleLowerCase("tr")
    .replace(/i̇/g, "i")
    .replace(/[çğıöşüâîû]/g, (letter) => TURKISH[letter] ?? letter)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, POST_LIMITS.slug)
    .replace(/-+$/g, "");

export type Inline =
  | { type: "text"; text: string }
  | { type: "b"; text: string }
  | { type: "i"; text: string }
  | { type: "a"; text: string; href: string };

export type Block =
  | { type: "h2" | "h3" | "p" | "quote"; text: string }
  | { type: "ul" | "ol"; items: string[] }
  | { type: "img"; photoId: string; alt: string }
  | { type: "hr" };

/** Links only to this site's pages or to http(s) addresses; anything else stays text. */
const safeHref = (href: string) => /^(\/(?!\/)[^\s]*|https?:\/\/[^\s]+)$/.test(href);

const INLINE = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(([^)\s]+(?:\([^)\s]*\))?)\)/g;

export const parseInline = (text: string): Inline[] => {
  const parts: Inline[] = [];
  let last = 0;
  const push = (part: Inline) => {
    const previous = parts[parts.length - 1];
    if (part.type === "text" && previous?.type === "text") previous.text += part.text;
    else parts.push(part);
  };
  for (const match of text.matchAll(INLINE)) {
    const index = match.index ?? 0;
    if (index > last) push({ type: "text", text: text.slice(last, index) });
    if (match[1] !== undefined) push({ type: "b", text: match[1] });
    else if (match[2] !== undefined) push({ type: "i", text: match[2] });
    else if (match[3] !== undefined && match[4] !== undefined && safeHref(match[4])) push({ type: "a", text: match[3], href: match[4] });
    else push({ type: "text", text: match[0] });
    last = index + match[0].length;
  }
  if (last < text.length) push({ type: "text", text: text.slice(last) });
  return parts;
};

const IMAGE = /^!\[([^\]]*)\]\(photo:([A-Za-z0-9_-]{1,64})\)$/;

export const parseMarkdown = (source: string): Block[] => {
  const blocks: Block[] = [];
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  let paragraph: string[] = [];
  let list: { type: "ul" | "ol"; items: string[] } | null = null;
  let quote: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({ type: "p", text: paragraph.join(" ") });
    if (list) blocks.push(list);
    if (quote.length) blocks.push({ type: "quote", text: quote.join(" ") });
    paragraph = [];
    list = null;
    quote = [];
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (line === "") {
      flush();
      continue;
    }
    const heading = /^(#{2,3})\s+(.+)$/.exec(line);
    const image = IMAGE.exec(line);
    const bullet = /^[-*]\s+(.+)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.+)$/.exec(line);
    const quoted = /^>\s?(.*)$/.exec(line);
    if (heading) {
      flush();
      blocks.push({ type: heading[1] === "##" ? "h2" : "h3", text: heading[2] ?? "" });
    } else if (/^(-{3,}|\*{3,})$/.test(line)) {
      flush();
      blocks.push({ type: "hr" });
    } else if (image) {
      flush();
      blocks.push({ type: "img", photoId: image[2] ?? "", alt: image[1] ?? "" });
    } else if (bullet || numbered) {
      const type = bullet ? "ul" : "ol";
      if (!list || list.type !== type) {
        flush();
        list = { type, items: [] };
      }
      list.items.push((bullet ?? numbered)?.[1] ?? "");
    } else if (quoted) {
      if (!quote.length) flush();
      quote.push(quoted[1] ?? "");
    } else {
      if (list || quote.length) flush();
      paragraph.push(line);
    }
  }
  flush();
  return blocks;
};

const inlineText = (text: string) => parseInline(text).map((part) => part.text).join("");

/** The words of a post, without markup: for descriptions, search and reading time. */
export const plainText = (source: string): string =>
  parseMarkdown(source)
    .map((block) => {
      if ("items" in block) return block.items.map(inlineText).join(" ");
      return "text" in block ? inlineText(block.text) : "";
    })
    .filter(Boolean)
    .join(" ");

export const readMinutes = (source: string): number => {
  const words = plainText(source).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
};

/** The blog post's public address. */
export const postPath = (slug: string) => `/blog/${slug}/`;
