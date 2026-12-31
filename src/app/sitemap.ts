import type { MetadataRoute } from "next";
import { legalDocs } from "@/content/legal-index";
import { serverMode } from "@/lib/api";
import { seoCategories } from "@/lib/seo-pages";
import { site } from "@/lib/site-config";

export const dynamic = "force-static";

const pages = ["/", "/ilanlar/", "/sistemini-sat/", "/takas/", "/sistem-topla/", "/pc-toplama/", "/sistemini-yukselt/", "/butceye-gore/", "/son-satilanlar/", "/parca-talebi/", "/hakkimizda/", "/garanti/", "/iletisim/", "/yasal/"];

/** The live sitemap (the server adds every published listing and blog post); the demo build lists "Demo hakkında" instead of the blog. */
export const sitemapPaths = (live: boolean) => [
  ...pages,
  ...seoCategories.map((page) => `/ikinci-el/${page.category}/`),
  ...(live ? ["/blog/", "/haberler/"] : ["/demo-hakkinda/"]),
  ...legalDocs.map((doc) => `/yasal/${doc.slug}/`),
];

export default function sitemap(): MetadataRoute.Sitemap {
  return sitemapPaths(serverMode).map((path) => ({
    url: `${site.url}${path}`,
    changeFrequency: path === "/ilanlar/" || path.startsWith("/ikinci-el/") ? "daily" : "monthly",
    priority: path === "/" ? 1 : path.startsWith("/yasal") ? 0.3 : path.startsWith("/ikinci-el/") ? 0.8 : 0.7,
  }));
}
